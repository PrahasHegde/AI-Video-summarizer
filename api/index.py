"""Vercel serverless entry point.

Vercel turns every file in /api into a function. This one exposes the FastAPI app from
/backend; vercel.json rewrites every /api/* request here, and FastAPI routes it by path.
"""

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "backend"))

from main import app  # noqa: E402,F401  (Vercel looks for a module-level `app`)
