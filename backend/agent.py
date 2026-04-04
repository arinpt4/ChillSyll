import asyncio
import json
import os
from openai import AsyncOpenAI

from .models import Topic, ParsedSyllabus, Resource, TopicGuide, StudyGuide
from .prompts import PARSE_SYSTEM, PARSE_RETRY_PREFIX, EVALUATE_TEMPLATES
from .search import search_topic

client = AsyncOpenAI()
MODEL = "gpt-4o-mini"


def _strip_fences(raw: str) -> str:
    """Remove markdown code fences from a string if present."""
    if raw.startswith("```"):
        raw = raw.split("```")[1]
        if raw.startswith("json"):
            raw = raw[4:]
    return raw.strip()


async def parse_syllabus(text: str) -> ParsedSyllabus:
    """Parse syllabus text into structured data using Claude."""
    last_error: Exception | None = None

    for attempt in range(2):
        prefix = PARSE_RETRY_PREFIX if attempt > 0 else ""
        resp = await client.chat.completions.create(
            model=MODEL,
            max_tokens=4096,
            messages=[
                {"role": "system", "content": PARSE_SYSTEM},
                {"role": "user", "content": prefix + text},
            ],
        )
        raw = _strip_fences(resp.choices[0].message.content.strip())
        try:
            data = json.loads(raw)
            return ParsedSyllabus(**data)
        except Exception as e:
            last_error = e
            if attempt == 1:
                raise ValueError(
                    f"LLM returned invalid JSON after retry: {last_error}"
                ) from last_error

    # Unreachable, but satisfies type checkers
    raise ValueError("parse_syllabus: unexpected exit from retry loop")


async def evaluate_resources(
    topic: Topic,
    course_title: str,
    search_results: list[dict],
    depth: str = "steady",
    prev_topic: str | None = None,
    next_topic: str | None = None,
) -> tuple[list[Resource], str, str | None, list[str] | None]:
    """Use the LLM to evaluate and select the best resources from search results.

    Returns (resources, summary, connections, key_concepts).
    """
    if not search_results:
        return [], "", None, None

    formatted = "\n\n".join(
        f"Title: {r.get('title', 'N/A')}\n"
        f"URL: {r.get('url', 'N/A')}\n"
        f"Content: {r.get('content', 'N/A')[:300]}"
        for r in search_results
    )

    template = EVALUATE_TEMPLATES[depth]
    format_kwargs: dict = {
        "topic_name": topic.name,
        "course_title": course_title,
        "results": formatted,
    }
    if depth == "deep_dive":
        format_kwargs["prev_topic"] = prev_topic or "N/A"
        format_kwargs["next_topic"] = next_topic or "N/A"

    prompt = template.format(**format_kwargs)

    for attempt in range(2):
        resp = await client.chat.completions.create(
            model=MODEL,
            max_tokens=2048,
            messages=[{"role": "user", "content": prompt}],
        )
        raw = _strip_fences(resp.choices[0].message.content.strip())
        try:
            data = json.loads(raw)
            # New format: data is an object with summary, resources, etc.
            if isinstance(data, dict):
                resources = [Resource(**r) for r in data.get("resources", [])]
                summary = data.get("summary", "")
                connections = data.get("connections", None)
                key_concepts = data.get("key_concepts", None)
                return resources, summary, connections, key_concepts
            # Backwards compat: data is a plain array
            elif isinstance(data, list):
                return [Resource(**r) for r in data], "", None, None
            else:
                raise ValueError(f"Unexpected JSON type: {type(data)}")
        except Exception as e:
            if attempt == 1:
                print(f"Failed to parse resources for {topic.name}: {e}")
                return [], "", None, None

    return [], "", None, None


async def process_topic(topic: Topic, course_title: str, depth: str = "steady") -> TopicGuide:
    """Search for and evaluate resources for a single topic."""
    search_results: list[dict] = []
    for attempt in range(2):
        try:
            search_results = await search_topic(topic.name, course_title)
            break
        except Exception as e:
            if attempt == 1:
                print(f"Search failed for {topic.name}: {e}")

    resources, summary, connections, key_concepts = await evaluate_resources(
        topic, course_title, search_results, depth=depth
    )
    return TopicGuide(
        topic=topic,
        resources=resources,
        summary=summary,
        connections=connections,
        key_concepts=key_concepts,
    )


async def generate_study_guide(
    syllabus: ParsedSyllabus,
    status_callback,  # async callback(topic_name: str, step: str, message: str)
    topic_callback,   # async callback(topic_guide: TopicGuide)
    depth: str = "steady",
) -> StudyGuide:
    """Process all topics with a concurrency limit of 4, streaming SSE events."""
    semaphore = asyncio.Semaphore(8)
    topics_list = syllabus.topics

    async def process_with_status(topic: Topic, index: int) -> TopicGuide:
        async with semaphore:
            await status_callback(
                topic.name,
                "searching",
                f"Searching for resources on {topic.name}...",
            )

            search_results: list[dict] = []
            for attempt in range(2):
                try:
                    search_results = await search_topic(
                        topic.name, syllabus.course_title
                    )
                    break
                except Exception as e:
                    if attempt == 1:
                        print(f"Search failed for {topic.name}: {e}")

            await status_callback(
                topic.name,
                "evaluating",
                f"Found {len(search_results)} results, evaluating quality...",
            )

            prev_topic = topics_list[index - 1].name if index > 0 else None
            next_topic = (
                topics_list[index + 1].name
                if index < len(topics_list) - 1
                else None
            )

            resources, summary, connections, key_concepts = await evaluate_resources(
                topic,
                syllabus.course_title,
                search_results,
                depth=depth,
                prev_topic=prev_topic,
                next_topic=next_topic,
            )
            topic_guide = TopicGuide(
                topic=topic,
                resources=resources,
                summary=summary,
                connections=connections,
                key_concepts=key_concepts,
            )

            await topic_callback(topic_guide)
            return topic_guide

    topic_guides = await asyncio.gather(
        *[process_with_status(t, i) for i, t in enumerate(syllabus.topics)],
        return_exceptions=True,
    )

    # Filter out exceptions while preserving the order from the original syllabus
    valid_guides: list[TopicGuide] = []
    for t, guide in zip(syllabus.topics, topic_guides):
        if isinstance(guide, Exception):
            print(f"Topic {t.name} failed: {guide}")
        else:
            valid_guides.append(guide)  # type: ignore[arg-type]

    total_resources = sum(len(g.resources) for g in valid_guides)
    total_minutes = sum(
        r.est_minutes
        for g in valid_guides
        for r in g.resources
        if r.est_minutes is not None
    )

    return StudyGuide(
        course_title=syllabus.course_title,
        topics=valid_guides,
        total_resources=total_resources,
        estimated_total_hours=round(total_minutes / 60, 1) if total_minutes else None,
    )
