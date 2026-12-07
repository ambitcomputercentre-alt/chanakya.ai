# StudyMate AI

One AI assistant for a student's college life, on a website and on WhatsApp. Both use the same
backend and the same AI tools, so anything done in chat shows up on the website and vice versa.

## Run it locally
```bash
python -m venv venv && source venv/bin/activate      # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                  # add your ANTHROPIC_API_KEY
cd backend && uvicorn main:app --reload
```
Open http://localhost:8000, create an account, and use the sections or the "Ask StudyMate" tab.

## Connect WhatsApp
1. developers.facebook.com > create an app (type: Business) > add the **WhatsApp** product.
2. In **API Setup** copy the temporary access token and the Phone number ID into `.env`
   (`WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`). For production create a permanent System User token.
3. Expose your local server: `ngrok http 8000`.
4. In WhatsApp > **Configuration** set Callback URL to `https://<your-ngrok-url>/webhook` and the Verify token to
   the value of `WHATSAPP_VERIFY_TOKEN`. Subscribe to the **messages** field.
5. Add your own number as a test recipient, then message the bot number from the same number you used to sign up.
   (Sign up with country code and no + or spaces, e.g. `919876543210`.)

Students are matched to accounts by phone number. Replies to students who messaged in the last 24 hours are free-form;
bot-initiated reminders need approved message templates.

## Files
- `backend/main.py`: REST API, login, WhatsApp webhook
- `backend/agent.py`: Claude with tools (add/list assignments, timetable, attendance, notes, marks)
- `backend/db.py`: SQLite database and queries
- `backend/whatsapp.py`: sends WhatsApp replies
- `frontend/index.html`: the website

## Before real users
- Move from SQLite to PostgreSQL, and hash/rotate auth tokens with expiry (or use Supabase Auth).
- Set `WHATSAPP_APP_SECRET` so webhook signatures are checked.
- Add HTTPS hosting (Render, Railway, or a VPS) and a rate limit on `/api/chat`.
- Next features: PDF upload and "ask my notes", exam reminders via WhatsApp templates, announcements.
