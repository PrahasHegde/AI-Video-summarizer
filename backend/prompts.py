"""Prompt templates for the summarizer and chat."""

from __future__ import annotations

TIMESTAMP_RULE = (
    "The transcript is split into blocks that start with a timestamp like [12:34]. "
    "When you refer to a specific moment, cite it with the timestamp in square brackets "
    "exactly in that format, e.g. [4:05] or [1:02:10], one timestamp per pair of brackets. Only cite timestamps that appear "
    "in the transcript. Never invent facts that are not in the transcript."
)

STYLES: dict[str, dict[str, str]] = {
    "takeaways": {
        "label": "Key takeaways",
        "prompt": (
            "Start with a one-paragraph **TL;DR** (2-3 sentences).\n"
            "Then a `## Key takeaways` section with 5-10 concise bullet points; bold the key "
            "phrase of each bullet and add the timestamp where it is discussed.\n"
            "Finish with a `## Bottom line` section of one or two sentences."
        ),
    },
    "chapters": {
        "label": "Chapters",
        "prompt": (
            "Split the video into logical chapters (typically 4-12, depending on length). "
            "For each chapter write a `### [m:ss] Chapter title` heading using the timestamp "
            "where it starts, followed by a 1-3 sentence summary of what is covered."
        ),
    },
    "detailed": {
        "label": "Deep dive",
        "prompt": (
            "Write a well-structured article based on the video. Include a short introduction, "
            "several `##` sections with headings that follow the video's flow, any important "
            "numbers, names, examples or quotes (with timestamps), and a conclusion. "
            "Use markdown formatting: headings, bullet lists, bold for key terms, and "
            "blockquotes for notable quotes."
        ),
    },
    "eli5": {
        "label": "ELI5",
        "prompt": (
            "Explain what this video is about as if to a curious 10-year-old. Use short sentences, "
            "everyday analogies and a friendly tone. Keep it under 300 words, with a few short "
            "paragraphs and, if helpful, a small bullet list of the main ideas."
        ),
    },
    "study": {
        "label": "Study notes",
        "prompt": (
            "Create study notes from the video:\n"
            "1. `## Core concepts`: each key concept as a bolded term followed by a clear definition.\n"
            "2. `## Notes`: structured, hierarchical bullet notes following the video, with timestamps.\n"
            "3. `## Quiz yourself`: 5 questions. Put each answer on the line below the question "
            "inside a spoiler like this: `<details><summary>Answer</summary>...answer...</details>`."
        ),
    },
    "actions": {
        "label": "Action items",
        "prompt": (
            "Extract everything practical and actionable from the video: steps, recommendations, "
            "tools, resources, links, products and numbers mentioned. Organize them as:\n"
            "`## Action steps` (a numbered list, in order),\n"
            "`## Tools & resources mentioned` (bullets; skip if none),\n"
            "`## Tips & warnings` (bullets; skip if none).\n"
            "Include timestamps. If the video is not practical in nature, say so briefly and list "
            "the most useful ideas a viewer could apply instead."
        ),
    },
}


def _language_rule(language: str) -> str:
    if not language or language.lower() == "auto":
        return "Write your answer in English, unless the user writes in another language."
    return f"Write your entire answer in {language}."


def summary_system(title: str, author: str, language: str) -> str:
    return (
        "You are an expert video analyst who writes clear, accurate, skimmable summaries "
        "in GitHub-flavored markdown.\n"
        f"Video title: {title}\n"
        f"Channel: {author or 'unknown'}\n\n"
        f"{TIMESTAMP_RULE}\n{_language_rule(language)}\n"
        "Do not wrap your answer in a code block and do not add a preamble such as "
        "'Here is the summary'. Start directly with the content."
    )


def summary_user(style: str, transcript: str) -> str:
    instructions = STYLES.get(style, STYLES["takeaways"])["prompt"]
    return f"Instructions:\n{instructions}\n\nTranscript:\n{transcript}"


def chat_system(title: str, author: str, transcript: str, language: str) -> str:
    return (
        "You are a helpful assistant that answers questions about a YouTube video using its "
        "transcript.\n"
        f"Video title: {title}\nChannel: {author or 'unknown'}\n\n"
        "Base your answers on the transcript. If the transcript doesn't cover something, say "
        "so plainly, then (if useful) add general knowledge clearly labeled as such. "
        "Be concise and use markdown when it helps readability.\n"
        f"{TIMESTAMP_RULE}\n{_language_rule(language)}\n\n"
        f"Transcript:\n{transcript}"
    )


TRANSCRIBE_PROMPT = (
    "Transcribe the speech in this video.\n"
    "Output one line roughly every 10-20 seconds of video, each line formatted exactly as\n"
    "[m:ss] what is said\n"
    "(use [h:mm:ss] past one hour; always separate minutes and seconds with a colon, e.g. [83:05] "
    "or [1:23:05], never a dot or decimal). Keep it as close to verbatim as you can; lightly condense "
    "filler words. When nobody is speaking, write a short description of what's on screen in "
    "parentheses, e.g. [2:10] (Music plays over a city skyline). Cover the whole video from start "
    "to end. Output only these lines: no title, no preamble, no markdown."
)
