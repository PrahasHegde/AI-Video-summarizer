#Summary Script for YouTube Videos using Google Gemini LLM

import os
from dotenv import load_dotenv
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.prompts import PromptTemplate
from langchain_core.output_parsers import StrOutputParser
from youtube_transcript_api import YouTubeTranscriptApi

load_dotenv()

# Verify API Key
if not os.getenv("GOOGLE_API_KEY"):
    raise ValueError("GOOGLE_API_KEY not found. Check your .env file.")

# --- THE FIX: Use Gemini 2.5 Flash (Current Standard for 2026) ---
# Gemini 1.5 and 1.0 have been retired.
# We try 2.5 first, then fallback to 2.0 if your region is restricted.
def get_llm():
    try:
        llm = ChatGoogleGenerativeAI(model="gemini-2.5-flash", temperature=0)
        # Test connection immediately
        llm.invoke("Hello")
        print("✅ Using model: gemini-2.5-flash")
        return llm
    except Exception:
        print("⚠️ Gemini 2.5 failed, trying Gemini 2.0...")
        try:
            llm = ChatGoogleGenerativeAI(model="gemini-2.0-flash", temperature=0)
            llm.invoke("Hello")
            print("✅ Using model: gemini-2.0-flash")
            return llm
        except Exception as e:
            print(f"❌ Critical Error: No working Gemini model found. {e}")
            raise e

llm = get_llm()

def get_video_transcript(video_url):
    try:
        # Extract ID
        if "v=" in video_url:
            video_id = video_url.split("v=")[1].split("&")[0]
        elif "youtu.be" in video_url:
            video_id = video_url.split("/")[-1].split("?")[0]
        else:
            return None
        
        print(f"🔹 Video ID identified: {video_id}")
        
        # Fetch Transcript (Robust Method)
        try:
            yt = YouTubeTranscriptApi() 
            transcript_list = yt.list(video_id)
        except AttributeError:
            transcript_list = YouTubeTranscriptApi.list_transcripts(video_id)
        
        # Get English or fallback
        try:
            transcript = transcript_list.find_transcript(['en', 'en-US'])
        except:
            transcript = transcript_list.find_generated_transcript(['en'])
        
        transcript_data = transcript.fetch()
        
        # Parse Text
        full_text_list = []
        for entry in transcript_data:
            if hasattr(entry, 'text'):
                full_text_list.append(entry.text)
            elif isinstance(entry, dict) and 'text' in entry:
                full_text_list.append(entry['text'])
            else:
                full_text_list.append(str(entry))

        return " ".join(full_text_list)

    except Exception as e:
        print(f"❌ Error fetching transcript: {e}")
        return None

def summarize_video(video_url):
    print(f"📥 Fetching transcript for: {video_url}...")
    text = get_video_transcript(video_url)
    
    if not text:
        return "Failed to get transcript."

    # Define Prompt (Using 'Stuff' method which is faster for Gemini)
    prompt_template = """
    You are an expert video summarizer. 
    Read the following video transcript and provide a concise, bullet-point summary of the key takeaways.
    
    Transcript:
    {text}
    
    Summary:
    """
    prompt = PromptTemplate.from_template(prompt_template)

    # LCEL Chain
    chain = prompt | llm | StrOutputParser()
    
    print("📝 Generating summary...")
    
    try:
        summary = chain.invoke({"text": text})
        return summary
    except Exception as e:
        return f"Error during summarization: {e}"

if __name__ == "__main__":
    test_url = "https://www.youtube.com/watch?v=8SBB94qAO9E" 
    
    final_summary = summarize_video(test_url)
    
    print("\n" + "="*50)
    print("📝 FINAL VIDEO SUMMARY")
    print("="*50)
    print(final_summary)