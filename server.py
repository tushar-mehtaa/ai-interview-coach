"""
IRA — AI Interview Coach: entrypoint.

Run with:
    python server.py
    # or
    uvicorn app.main:app --reload --port 8000
"""

import uvicorn

if __name__ == "__main__":
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
