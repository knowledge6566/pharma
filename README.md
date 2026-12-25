# MediWeb — starter project

A starter SaaS foundation for pharmacy websites. Includes a responsive marketing site, registration/login, pharmacy profile management, product create/list/delete, Express API, MongoDB Atlas connection, and tenant-scoped data access.

## Requirements
- Node.js 18 or newer
- npm
- MongoDB Atlas account
- VS Code (optional)

## 1. Open the project
Extract the ZIP, open the `MEDIWEB` folder in VS Code, then open a terminal in VS Code.

## 2. Configure MongoDB Atlas
1. Create a MongoDB Atlas cluster.
2. Create a database user and password.
3. In Network Access, allow your development IP address.
4. Choose Connect → Drivers and copy the connection string.
5. In `backend`, duplicate `.env.example` and name the copy `.env`.
6. Replace `MONGODB_URI` with your Atlas URI. Replace `<password>` with your database user's password and use the database name `mediweb`.
7. Set `JWT_SECRET` to a long random secret (at least 32 characters).

Do not commit `.env` or share it publicly.

## 3. Install and run the backend
```bash
cd backend
npm install
npm run dev
```
API health check: http://localhost:5000/api/health

## 4. Run the frontend
Keep the backend terminal running. Open a second terminal at the project root:
```bash
cd frontend
npx serve . -l 5500
```
Then open http://localhost:5500

If you use VS Code Live Server instead, update `CLIENT_ORIGIN` in `backend/.env` to the exact Live Server origin (commonly `http://127.0.0.1:5500`) and restart the backend.

## Included API endpoints
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/pharmacy/me` (JWT required)
- `PUT /api/pharmacy/me` (JWT required)
- `GET /api/products` (JWT required)
- `POST /api/products` (JWT required)
- `DELETE /api/products/:id` (JWT required)
- `GET /api/health`

## Project structure
```text
MEDIWEB/
├── frontend/
│   ├── index.html
│   ├── pages/
│   ├── css/
│   ├── js/
│   └── assets/
├── backend/
│   ├── config/
│   ├── models/
│   ├── controllers/
│   ├── routes/
│   ├── middleware/
│   ├── services/
│   ├── utils/
│   ├── server.js
│   ├── package.json
│   └── .env.example
├── .gitignore
└── README.md
```

## Important scope and production notes
This is a functional starter foundation, not a finished commercial SaaS. The current frontend includes the landing page, register/login and owner dashboard. Backend authentication, pharmacy profile and basic product CRUD are implemented. Subscription billing, payment gateway, public storefront rendering, image uploads, email verification/password reset, full super-admin controls, audit logging, automated tests and production deployment hardening are not included yet. The displayed pricing is illustrative and no payment is collected. Do not use this as a production pharmacy/medical ordering system without appropriate legal, security and privacy review.
