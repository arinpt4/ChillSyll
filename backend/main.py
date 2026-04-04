import asyncio
import io
import json

import PyPDF2
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from openai import AsyncOpenAI
from pydantic import BaseModel

from .agent import generate_study_guide, parse_syllabus
from .models import ChatRequest, ParsedSyllabus, Topic, TopicGuide
from .prompts import CHAT_SYSTEM_TEMPLATE, FLASHCARD_TEMPLATE, QUIZ_TEMPLATE, FLOWCHART_TEMPLATE

load_dotenv()

app = FastAPI(title="ChillSyll API", version="1.0.0")
openai_client = AsyncOpenAI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------


@app.get("/api/health")
async def health() -> dict:
    return {"status": "ok"}


# ---------------------------------------------------------------------------
# Parse
# ---------------------------------------------------------------------------


def _extract_pdf_text(pdf_bytes: bytes) -> str:
    """Extract plain text from a PDF using PyPDF2."""
    reader = PyPDF2.PdfReader(io.BytesIO(pdf_bytes))
    parts: list[str] = []
    for page in reader.pages:
        text = page.extract_text()
        if text:
            parts.append(text)
    return "\n".join(parts)


@app.post("/api/parse")
async def parse_endpoint(request: Request) -> dict:
    """
    Accept either:
      - JSON body  {"text": "..."}, or
      - A multipart PDF upload with a `file` field.

    Returns the ParsedSyllabus as JSON.
    """
    content_type = request.headers.get("content-type", "")
    syllabus_text: str = ""

    if "application/json" in content_type:
        # --- Plain-text path (JSON body) ---
        body = await request.json()
        syllabus_text = body.get("text", "")
        if not syllabus_text or not syllabus_text.strip():
            raise HTTPException(
                status_code=400,
                detail="Provide a non-empty 'text' field.",
            )

    elif "multipart/form-data" in content_type:
        # --- PDF upload path ---
        form = await request.form()
        file = form.get("file")
        if file is None:
            raise HTTPException(
                status_code=400,
                detail="Provide a PDF file upload.",
            )
        print(f"[parse] Received file: name={getattr(file, 'filename', '?')}, "
              f"content_type={getattr(file, 'content_type', '?')}")
        # Accept PDF or generic binary uploads (some browsers send octet-stream)
        file_ct = getattr(file, "content_type", "") or ""
        file_name = getattr(file, "filename", "") or ""
        is_pdf = "pdf" in file_ct.lower() or file_name.lower().endswith(".pdf")
        if not is_pdf:
            raise HTTPException(
                status_code=415,
                detail=f"Only PDF files are supported. Got content_type={file_ct!r}, filename={file_name!r}.",
            )
        pdf_bytes = await file.read()
        print(f"[parse] PDF bytes: {len(pdf_bytes)}")
        try:
            syllabus_text = _extract_pdf_text(pdf_bytes)
        except Exception as exc:
            raise HTTPException(
                status_code=422,
                detail=f"Failed to read PDF: {exc}",
            ) from exc

        print(f"[parse] Extracted text length: {len(syllabus_text)} chars")
        print(f"[parse] First 200 chars: {syllabus_text[:200]!r}")

        if len(syllabus_text.strip()) < 50:
            raise HTTPException(
                status_code=422,
                detail=(
                    "Could not extract enough text from this PDF (fewer than 50 "
                    "characters recovered). This usually happens with scanned or "
                    "image-only PDFs. Please copy and paste the syllabus text "
                    "directly instead."
                ),
            )
    else:
        raise HTTPException(
            status_code=400,
            detail="Provide either a JSON body with 'text' or a multipart PDF file upload.",
        )

    try:
        parsed = await parse_syllabus(syllabus_text)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    return parsed.model_dump()


# ---------------------------------------------------------------------------
# Generate (SSE streaming)
# ---------------------------------------------------------------------------


class GenerateRequest(BaseModel):
    course_title: str
    instructor: str | None = None
    topics: list[Topic]
    depth: str = "steady"


async def _event_generator(syllabus: ParsedSyllabus, depth: str = "steady"):
    """
    Async generator that drives the study-guide pipeline and yields SSE frames.

    Frame format:
        event: <name>\ndata: <json>\n\n
    """
    queue: asyncio.Queue = asyncio.Queue()

    async def status_cb(topic_name: str, step: str, message: str) -> None:
        await queue.put(
            ("status", {"topic": topic_name, "step": step, "message": message})
        )

    async def topic_cb(topic_guide: TopicGuide) -> None:
        await queue.put(("topic_complete", {"topic_guide": topic_guide.model_dump()}))

    async def run() -> None:
        try:
            study_guide = await generate_study_guide(
                syllabus, status_cb, topic_cb, depth=depth
            )
            await queue.put(("complete", {"study_guide": study_guide.model_dump()}))
        except Exception as exc:
            await queue.put(("error", {"message": str(exc)}))
        finally:
            await queue.put(None)  # sentinel — signals the generator to stop

    asyncio.create_task(run())

    while True:
        item = await queue.get()
        if item is None:
            break
        event_name, data = item
        yield f"event: {event_name}\ndata: {json.dumps(data)}\n\n"


@app.post("/api/generate")
async def generate_endpoint(req: GenerateRequest) -> StreamingResponse:
    """
    Accept a GenerateRequest JSON body and stream a study guide back as SSE.

    The client should listen for the following named events:
      - status        {"topic": str, "step": str, "message": str}
      - topic_complete {"topic_guide": TopicGuide}
      - complete      {"study_guide": StudyGuide}
      - error         {"message": str}
    """
    syllabus = ParsedSyllabus(
        course_title=req.course_title,
        instructor=req.instructor,
        topics=req.topics,
    )

    if not syllabus.topics:
        raise HTTPException(
            status_code=422,
            detail="The syllabus contains no topics to generate a study guide for.",
        )

    return StreamingResponse(
        _event_generator(syllabus, depth=req.depth),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",  # disable Nginx buffering in production
        },
    )


# ---------------------------------------------------------------------------
# Chat (SSE streaming)
# ---------------------------------------------------------------------------


async def _chat_stream(req: ChatRequest):
    """Async generator that streams chat tokens as SSE frames."""
    # Build the study guide context
    guide = req.study_guide
    course_title = guide.get("course_title", "Unknown Course")
    topics_list = ", ".join(
        t.get("topic", {}).get("name", "")
        for t in guide.get("topics", [])
    )
    guide_json = json.dumps(guide, indent=2)

    system_prompt = CHAT_SYSTEM_TEMPLATE.format(
        course_title=course_title,
        topics_list=topics_list,
        guide_json=guide_json,
    )

    # Build messages: system + last 20 history messages + new user message
    messages: list[dict] = [{"role": "system", "content": system_prompt}]
    for msg in req.conversation_history[-20:]:
        messages.append({"role": msg.role, "content": msg.content})
    messages.append({"role": "user", "content": req.message})

    stream = await openai_client.chat.completions.create(
        model="gpt-4o-mini",
        messages=messages,
        stream=True,
    )

    async for chunk in stream:
        delta = chunk.choices[0].delta if chunk.choices else None
        if delta and delta.content:
            yield f"data: {json.dumps({'token': delta.content})}\n\n"

    yield f"data: {json.dumps({'done': True})}\n\n"


@app.post("/api/chat")
async def chat_endpoint(req: ChatRequest) -> StreamingResponse:
    """
    Accept a ChatRequest and stream back chat tokens as SSE.

    Event format:
      data: {"token": "..."}\n\n   — for each token
      data: {"done": true}\n\n     — when complete
    """
    return StreamingResponse(
        _chat_stream(req),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


# ---------------------------------------------------------------------------
# Refresh single topic
# ---------------------------------------------------------------------------


class RefreshTopicRequest(BaseModel):
    course_title: str
    topic: dict
    depth: str = "steady"


@app.post("/api/refresh-topic")
async def refresh_topic_endpoint(req: RefreshTopicRequest) -> dict:
    from .agent import evaluate_resources
    from .search import search_topic
    from .models import Topic

    topic = Topic(name=req.topic.get("name", ""), week=req.topic.get("week"), group=req.topic.get("group"))

    search_results = await search_topic(topic.name, req.course_title)
    resources, summary, connections, key_concepts = await evaluate_resources(
        topic, req.course_title, search_results, depth=req.depth
    )

    return {
        "topic_guide": {
            "topic": topic.model_dump(),
            "resources": [r.model_dump() for r in resources],
            "summary": summary,
            "connections": connections,
            "key_concepts": key_concepts,
        }
    }


# ---------------------------------------------------------------------------
# Flashcards
# ---------------------------------------------------------------------------


class FlashcardRequest(BaseModel):
    course_title: str
    topics: list[dict]


@app.post("/api/flashcards")
async def flashcards_endpoint(req: FlashcardRequest) -> dict:
    import json as json_mod

    prompt = FLASHCARD_TEMPLATE.format(
        course_title=req.course_title,
        topics_json=json_mod.dumps(req.topics, indent=2),
    )

    resp = await openai_client.chat.completions.create(
        model="gpt-4o-mini",
        max_tokens=4096,
        response_format={"type": "json_object"},
        messages=[{"role": "user", "content": prompt}],
    )

    data = json_mod.loads(resp.choices[0].message.content)
    return data


# ---------------------------------------------------------------------------
# Quiz
# ---------------------------------------------------------------------------


class QuizRequest(BaseModel):
    course_title: str
    topic: dict


@app.post("/api/quiz")
async def quiz_endpoint(req: QuizRequest) -> dict:
    import json as json_mod

    prompt = QUIZ_TEMPLATE.format(
        topic_name=req.topic.get("name", ""),
        course_title=req.course_title,
        summary=req.topic.get("summary", ""),
        key_concepts=", ".join(req.topic.get("key_concepts", []) or []),
    )

    resp = await openai_client.chat.completions.create(
        model="gpt-4o-mini",
        max_tokens=2048,
        response_format={"type": "json_object"},
        messages=[{"role": "user", "content": prompt}],
    )

    data = json_mod.loads(resp.choices[0].message.content)
    return data


# ---------------------------------------------------------------------------
# Flow Chart
# ---------------------------------------------------------------------------


class FlowChartRequest(BaseModel):
    course_title: str
    topics: list[dict]


@app.post("/api/flowchart")
async def flowchart_endpoint(req: FlowChartRequest) -> dict:
    import json as json_mod

    prompt = FLOWCHART_TEMPLATE.format(
        course_title=req.course_title,
        topics_json=json_mod.dumps(req.topics, indent=2),
    )

    resp = await openai_client.chat.completions.create(
        model="gpt-4o-mini",
        max_tokens=4096,
        response_format={"type": "json_object"},
        messages=[{"role": "user", "content": prompt}],
    )

    data = json_mod.loads(resp.choices[0].message.content)
    return data
