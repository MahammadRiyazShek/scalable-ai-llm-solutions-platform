"""
Scalable AI/LLM Solutions Platform — Backend
Azure OpenAI + LangChain + CrewAI

Provides 4 capabilities: chat, summarize, classify, multi-agent workflow.
Run: pip install -r requirements.txt && uvicorn platform:app --reload
"""
import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from langchain_openai import AzureChatOpenAI
from langchain.chains import ConversationChain
from langchain.memory import ConversationBufferMemory
from langchain.prompts import ChatPromptTemplate
from crewai import Agent, Task, Crew, Process

llm = AzureChatOpenAI(
    azure_endpoint=os.getenv("AZURE_OPENAI_ENDPOINT"),
    api_key=os.getenv("AZURE_OPENAI_API_KEY"),
    azure_deployment=os.getenv("CHAT_DEPLOYMENT","gpt-4"),
    openai_api_version="2024-02-15-preview", temperature=0.3
)

app = FastAPI(title="Scalable AI/LLM Platform")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

# === Session-keyed conversation memory ===
sessions: dict = {}

class ChatRequest(BaseModel):
    session_id: str
    message: str

class SummarizeRequest(BaseModel):
    text: str
    length: str = "medium"   # short | medium | long

class ClassifyRequest(BaseModel):
    text: str
    task: str = "support"    # support | sentiment | urgency

class WorkflowRequest(BaseModel):
    task: str

@app.post("/api/chat")
def chat(req: ChatRequest):
    if req.session_id not in sessions:
        sessions[req.session_id] = ConversationChain(
            llm=llm, memory=ConversationBufferMemory()
        )
    chain = sessions[req.session_id]
    return {"reply": chain.predict(input=req.message)}

@app.post("/api/summarize")
def summarize(req: SummarizeRequest):
    instructions = {
        "short":  "in 1-2 concise sentences",
        "medium": "as 3-5 bullet points",
        "long":   "as a detailed paragraph",
    }[req.length]
    prompt = ChatPromptTemplate.from_template(
        "Summarize the following text {instr}. Be accurate and faithful.\n\nTEXT:\n{text}\n\nSUMMARY:"
    )
    chain = prompt | llm
    return {"summary": chain.invoke({"instr": instructions, "text": req.text}).content}

@app.post("/api/classify")
def classify(req: ClassifyRequest):
    schemas = {
        "support":   "[Technical Issue, Billing, Account, Product Inquiry, Complaint, Other]",
        "sentiment": "[Positive, Negative, Neutral]",
        "urgency":   "[Critical, High, Normal, Low]",
    }
    prompt = ChatPromptTemplate.from_template(
        "Classify the following text into exactly one of these categories: {schema}\n"
        "Respond with: <category>|<confidence 0-100>\n\nTEXT: {text}"
    )
    out = (prompt | llm).invoke({"schema": schemas[req.task], "text": req.text}).content
    cat, conf = (out.split("|") + ["?", "0"])[:2]
    return {"category": cat.strip(), "confidence": int(conf.strip() or 0)}

# === CrewAI multi-agent workflow ===
researcher = Agent(role="Researcher", goal="Gather relevant data and context",
                   backstory="Senior data researcher.", llm=llm, verbose=False)
analyst    = Agent(role="Analyst",    goal="Identify patterns and insights",
                   backstory="Senior business analyst.", llm=llm, verbose=False)
writer     = Agent(role="Writer",     goal="Draft clear, actionable recommendations",
                   backstory="Technical writer.", llm=llm, verbose=False)
reviewer   = Agent(role="Reviewer",   goal="Quality check and final synthesis",
                   backstory="Senior reviewer.", llm=llm, verbose=False)

@app.post("/api/workflow")
def workflow(req: WorkflowRequest):
    t1 = Task(description=f"Research relevant context for: {req.task}", agent=researcher, expected_output="Research findings")
    t2 = Task(description="Analyze the research findings.",              agent=analyst,    expected_output="Key insights")
    t3 = Task(description="Write recommendations from the analysis.",    agent=writer,     expected_output="Actionable recommendations")
    t4 = Task(description="Review and finalize the recommendations.",    agent=reviewer,   expected_output="Final report")
    crew = Crew(agents=[researcher, analyst, writer, reviewer],
                tasks=[t1, t2, t3, t4], process=Process.sequential, verbose=False)
    return {"result": str(crew.kickoff())}

@app.get("/api/health")
def health():
    return {"status": "OK", "platform": "Azure OpenAI + LangChain + CrewAI", "capabilities": ["chat","summarize","classify","workflow"]}
