# AI Usage Declaration

This project uses AI assistance in two ways.

## Development Assistance

AI assistance was used to help create and refine the application structure, UI, backend routes, documentation, and implementation details.

## Runtime AI Features

The application can call Google Gemini through the backend to generate astrology CRM guidance and future-prediction style responses. The API key is read on the server from `GEMINI_API_KEY`.

## Safeguards

- AI output is framed as spiritual and practical guidance, not guaranteed prediction.
- The backend includes local fallback responses when Gemini is unavailable.
- The system prompt instructs the model to avoid medical, legal, financial, harmful, or fear-based claims.
- User-provided birth and consultation details are sent to Gemini only when an AI endpoint is used.

## Human Responsibility

All AI-generated astrology guidance should be reviewed by a qualified human operator or astrologer before being treated as final customer advice.
