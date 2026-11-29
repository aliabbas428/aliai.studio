# PakChat MVP

Pakistan-focused WhatsApp-style messaging MVP.

## Current scope
- User creation with phone + name
- User search
- 1-to-1 chat creation
- Text messages
- Cloudflare Worker API
- Cloudflare D1 database
- Android starter client

## Not production-ready yet
OTP verification, end-to-end encryption, media storage, WebSockets, push notifications, rate limiting, abuse protection, voice/video calls, and production authentication still need to be implemented.

## Backend
cd pakchat/backend
npm install
npx wrangler login
npx wrangler d1 create pakchat-db
# Put the returned database_id in wrangler.toml
npx wrangler d1 execute pakchat-db --file=./schema.sql
npx wrangler deploy
