# app.py (prototype1 - AI Video Summarizer using Google Gemini and YouTube Transcript API)

import streamlit as st
import os
from dotenv import load_dotenv
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.prompts import PromptTemplate
from langchain_core.output_parsers import StrOutputParser
from youtube_transcript_api import YouTubeTranscriptApi

# Page Config
st.set_page_config(page_title="AI Video Summarizer", page_icon="🎬", layout="wide")

# 1. Load Environment Variables (This looks for your .env file)
load_dotenv()

# 2. Get API Key directly from .env
api_key = os.getenv("GOOGLE_API_KEY")

# --- SIDEBAR ---
with st.sidebar:
    st.header("⚙️ Settings")
    
    # If the .env file is missing or empty, ask the user manually
    if not api_key:
        api_key = st.text_input("Enter Google API Key", type="password")
        if not api_key:
            st.warning("⚠️ Please enter your API key to continue.")
            st.stop()
    else:
        st.success("✅ API Key Loaded")
    
    # Set the key for LangChain
    os.environ["GOOGLE_API_KEY"] = api_key

    st.divider()
    model_choice = st.selectbox(
        "Choose Model", 
        ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash-latest"],
        index=0
    )
    summary_style = st.radio(
        "Summary Style",
        ["Concise Bullets", "Detailed Blog Post", "ELI5 (Explain Like I'm 5)"]
    )

# --- FUNCTIONS ---

@st.cache_resource
def get_llm(model_name):
    return ChatGoogleGenerativeAI(model=model_name, temperature=0.3)

def extract_video_id(url):
    if "v=" in url:
        return url.split("v=")[1].split("&")[0]
    elif "youtu.be" in url:
        return url.split("/")[-1].split("?")[0]
    return None

@st.cache_data(show_spinner=False)
def get_transcript(video_id):
    try:
        try:
            yt = YouTubeTranscriptApi()
            transcript_list = yt.list(video_id)
        except AttributeError:
            transcript_list = YouTubeTranscriptApi.list_transcripts(video_id)

        try:
            transcript = transcript_list.find_transcript(['en', 'en-US'])
        except:
            transcript = transcript_list.find_generated_transcript(['en'])
            
        transcript_data = transcript.fetch()
        
        full_text = []
        for entry in transcript_data:
            if hasattr(entry, 'text'):
                full_text.append(entry.text)
            elif isinstance(entry, dict) and 'text' in entry:
                full_text.append(entry['text'])
            else:
                full_text.append(str(entry))
                
        return " ".join(full_text)
    except Exception as e:
        st.error(f"Error fetching transcript: {e}")
        return None

# --- MAIN UI ---

st.title("🎬 YouTube AI Assistant")
st.markdown("Paste a YouTube link below to summarize it or chat with the video content.")

video_url = st.text_input("YouTube Video URL", placeholder="https://www.youtube.com/watch?v=...")

if video_url:
    video_id = extract_video_id(video_url)
    
    if video_id:
        col1, col2 = st.columns([1, 2])
        with col1:
            st.image(f"http://img.youtube.com/vi/{video_id}/0.jpg", use_column_width=True)
        
        if st.button("Analyze Video", type="primary"):
            with st.status("🚀 Processing video...", expanded=True) as status:
                st.write("📥 Fetching transcript...")
                transcript_text = get_transcript(video_id)
                
                if transcript_text:
                    status.update(label="✅ Transcript loaded!", state="complete", expanded=False)
                    st.session_state.transcript = transcript_text
                else:
                    status.update(label="❌ Failed to load transcript.", state="error")
                    st.stop()

if "transcript" in st.session_state and st.session_state.transcript:
    tab1, tab2, tab3 = st.tabs(["📝 Summary", "💬 Chat with Video", "📜 Full Transcript"])
    
    with tab1:
        st.subheader("Video Summary")
        if st.button("Generate Summary"):
            llm = get_llm(model_choice)
            
            if summary_style == "Concise Bullets":
                prompt_text = "Summarize the following video transcript in concise bullet points highlighting the key takeaways:\n\n{text}"
            elif summary_style == "Detailed Blog Post":
                prompt_text = "Write a comprehensive blog post based on this video transcript. Use headings, introduction, and conclusion:\n\n{text}"
            else: 
                prompt_text = "Explain the content of this video transcript like I am a 5-year-old using simple analogies:\n\n{text}"
                
            prompt = PromptTemplate.from_template(prompt_text)
            chain = prompt | llm | StrOutputParser()
            
            with st.spinner("Writing summary..."):
                try:
                    summary = chain.invoke({"text": st.session_state.transcript})
                    st.markdown(summary)
                except Exception as e:
                    st.error(f"Summarization error: {e}")

    with tab2:
        st.subheader("Ask questions about the video")
        if "messages" not in st.session_state:
            st.session_state.messages = []

        for message in st.session_state.messages:
            with st.chat_message(message["role"]):
                st.markdown(message["content"])

        if user_question := st.chat_input("What specific detail are you looking for?"):
            st.session_state.messages.append({"role": "user", "content": user_question})
            with st.chat_message("user"):
                st.markdown(user_question)

            with st.chat_message("assistant"):
                llm = get_llm(model_choice)
                chat_prompt = PromptTemplate.from_template(
                    """
                    You are a helpful assistant. Answer the user's question based ONLY on the video transcript provided below.
                    If the answer is not in the transcript, say "I couldn't find that information in the video."
                    
                    Transcript:
                    {transcript}
                    
                    User Question: {question}
                    """
                )
                chain = chat_prompt | llm | StrOutputParser()
                response = chain.invoke({
                    "transcript": st.session_state.transcript,
                    "question": user_question
                })
                st.markdown(response)
                st.session_state.messages.append({"role": "assistant", "content": response})

    with tab3:
        with st.expander("View Raw Transcript"):
            st.text_area("Transcript", st.session_state.transcript, height=300)