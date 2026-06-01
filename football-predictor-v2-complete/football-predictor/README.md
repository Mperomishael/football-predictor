# FootIQ v2 — Statistical Football Prediction Platform

> Statistical decision-support engine for generating safer football betting slips.
> NOT a guaranteed-win system. Built on disciplined statistical analysis and responsible gambling principles.

## Quick Start (Docker)

```bash
cp .env.example .env          # Fill in API keys and JWT secrets
docker-compose up -d
docker exec footiq-frontend sh -c "npx prisma migrate deploy && npm run db:seed"
```
Open http://localhost:3000 — Login: admin@footiq.ai / Admin@footiq1!

## Manual Setup

```bash
# Frontend (Next.js)
cd frontend && npm install
npx prisma generate && npx prisma migrate dev --name init
npm run db:seed && npm run dev

# Prediction service (FastAPI)
cd prediction-service
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

## v2 Features

### 3 Engine Modes
| Mode | Min Conf | Max Odds | Markets |
|------|----------|----------|---------|
| SAFE | 78% | 15x | Over 1.5, Under 4.5, Double Chance, Team Over 0.5 |
| BALANCED | 65% | 50x | + Over 2.5, Draw No Bet |
| AGGRESSIVE | 55% | 200x | + BTTS, Home Win, Away Win |

### Core Systems
- **Correlation Detection** — blocks dangerous same-match picks (e.g. Team Win + Team BTTS)
- **Anti-Duplication** — generates statistically independent slips using Jaccard similarity
- **League Reliability** — scores each league 0-100 for predictability and upset frequency
- **Confidence Calibration** — learns from WON/LOST history to recalibrate overconfident markets
- **Prediction Reasoning** — human-readable insights per fixture
- **Result Sync** — auto-marks predictions WON/LOST after matches; drives calibration
- **Safety Validator** — refuses unrealistic requests, recommends safe ranges

### Daily Workflow
```
6:00 AM  Sync fixtures from API-Football
8:00 AM  Sync odds every 30 min (The Odds API)
11:30 PM Sync results, mark WON/LOST, update calibration
7:00 AM  Late result catch-up sync
```
Automate: `npm run scheduler`

## API Keys
- **API-Football**: https://rapidapi.com/api-sports/api/api-football (Free: 100/day)
- **The Odds API**: https://the-odds-api.com (Free: 500/month)

## Pages
| Page | Path | Description |
|------|------|-------------|
| Predictions | /dashboard | Today's predictions with confidence meters |
| Slip Generator | /dashboard/slips | Generate N diversified slips |
| Performance | /dashboard/performance | Self-learning market analytics |
| History | /dashboard/history | WON/LOST tracking |
| League Intelligence | /dashboard/leagues | League reliability scores |
| Data Sync | /admin/sync | Trigger fixture/odds/result sync |
| Engine Weights | /admin/weights | Tune prediction weights |
| API Usage | /admin/api-usage | Monitor quota |

## Architecture
```
Next.js 15 (frontend + API routes)
  ↓
FastAPI Prediction Service
  ├── engine.py          Poisson model, 8 weighted factors
  ├── safe_engine.py     SAFE/BALANCED/AGGRESSIVE modes
  ├── correlation_detector.py
  ├── league_reliability.py
  ├── reasoning.py       Human-readable insights
  └── confidence_calibration.py
  ↓
PostgreSQL (Prisma ORM) + Redis Cache
```

## Safety Notice
FootIQ is a statistical analysis tool. Football is unpredictable.
Never bet more than you can afford to lose. https://begambleaware.org
