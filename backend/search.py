import os
from tavily import TavilyClient


def get_client() -> TavilyClient:
    return TavilyClient(api_key=os.environ["TAVILY_API_KEY"])


async def search_topic(topic_name: str, course_title: str) -> list[dict]:
    """Make 2 Tavily searches for a topic and return combined results."""
    client = get_client()
    results = []

    queries = [
        f'"{topic_name}" {course_title} free tutorial explanation',
        f'"{topic_name}" practice problems exercises free',
    ]

    for query in queries:
        try:
            resp = client.search(
                query=query,
                search_depth="basic",
                max_results=5,
            )
            results.extend(resp.get("results", []))
        except Exception as e:
            print(f"Tavily search failed for query '{query}': {e}")

    return results
