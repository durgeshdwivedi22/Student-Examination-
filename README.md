# 🎓 School Examination Management System

A full-stack web-based School Examination Management System designed to simplify and digitize school administration and examination operations. The platform provides role-based access for Super Admins, School Admins, and Teachers to manage students, classes, subjects, examinations, teacher assignments, and student marks efficiently.

## 🚀 Features

### 🔐 Authentication & Authorization
- Secure user login.
- JWT-based authentication.
- Role-based access control.
- Protected routes for different user roles.
- Show/Hide password functionality.

### 👨‍💼 Super Admin Dashboard
- Centralized system administration.
- Manage school administration.
- Access system-level information.

### 🏫 School Admin Dashboard
- Create and manage classes.
- Manage streams and subjects.
- Register and manage students.
- Assign teachers to classes, streams, and subjects.
- Manage examination schedules.
- Organize academic information.

### 👨‍🏫 Teacher Dashboard
- View assigned classes, streams, and subjects.
- Access assigned examination schedules.
- Enter student examination marks.
- Update previously saved marks.
- Manage student examination status:
  - Present (P)
  - Absent (A)
  - Medical Leave (ML)

## 🛠️ Technology Stack

### Frontend
- React.js
- JavaScript
- HTML5
- CSS3
- Axios
- React Router DOM
- Lucide React

### Backend
- Node.js
- Express.js
- RESTful APIs
- JWT Authentication

### Database
- Microsoft SQL Server

### Development Tools
- Visual Studio Code
- Git
- GitHub
- Postman

## 📂 Project Structure

```text
E_System/
│
├── Client/
│   └── vite-project/
│       ├── src/
│       │   ├── components/
│       │   ├── pages/
│       │   ├── services/
│       │   ├── assets/
│       │   └── ...
│       └── package.json
│
├── Server/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── routes/
│   ├── services/
│   ├── package.json
│   └── server.js
│
└── README.md
```

*Note: The structure above is illustrative. Adjust folder names to match your actual project.*

## ⚙️ Installation & Setup

### 1. Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

### 2. Navigate to the Project

```bash
cd E_System
```

### 3. Backend Setup

```bash
cd Server
npm install
```

Create a `.env` file inside the Server directory:

```env
PORT=5000
DB_SERVER=localhost
DB_DATABASE=SchoolExamDB
JWT_SECRET=your_secret_key
```

Add any other database configuration variables required by your backend.

Start the backend:

```bash
npm start
```

### 4. Frontend Setup

Open another terminal:

```bash
cd Client/vite-project
npm install
npm run dev
```

The frontend will generally be available at:

```text
http://localhost:5173
```

## 🔒 Security

- Authentication using JWT.
- Role-based authorization.
- Protected frontend routes.
- Backend API access control.
- Environment variables for sensitive configuration.

**Important:** Never upload your `.env` file, database passwords, or JWT secrets to GitHub.

## 🎯 Project Objective

The main objective of this project is to modernize school examination management by reducing manual work, improving data organization, simplifying teacher responsibilities, and providing a centralized platform for managing academic and examination-related activities.

## 👨‍💻 Developer

**Durgesh Dwivedi**

B.Tech – Computer Science and Engineering

**Technical Skills:**
- JavaScript
- React.js
- Node.js
- Express.js
- SQL Server
- REST API Development
- Full-Stack Web Development

---

⭐ If you find this project useful, consider giving it a star!
