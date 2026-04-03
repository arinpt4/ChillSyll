from pydantic import BaseModel


class Topic(BaseModel):
    name: str
    week: str | None = None
    group: str | None = None       # e.g. "Midterm 1", "Final", "Week 3" — the grouping label
    description: str | None = None


class ParsedSyllabus(BaseModel):
    course_title: str
    instructor: str | None = None
    group_type: str = "week"       # "exam" or "week"
    topics: list[Topic]


class Resource(BaseModel):
    title: str
    url: str
    type: str  # "video" | "article" | "practice" | "interactive"
    source: str
    why_useful: str
    est_minutes: int | None = None


class TopicGuide(BaseModel):
    topic: Topic
    resources: list[Resource]
    summary: str = ""
    connections: str | None = None
    key_concepts: list[str] | None = None


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    message: str
    study_guide: dict
    conversation_history: list[ChatMessage] = []


class StudyGuide(BaseModel):
    course_title: str
    topics: list[TopicGuide]
    total_resources: int
    estimated_total_hours: float | None = None
