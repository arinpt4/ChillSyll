#!/bin/bash
set -e

# Install Python dependencies
pip install -r backend/requirements.txt

# Build frontend
cd frontend
npm install
npm run build
