import { Navigate, Route, Routes } from 'react-router-dom';
import { isAuthenticated } from '../shared/utils/auth';
import Login from '../features/auth/Login';
import Unauthorized from '../shared/components/Unauthorized';
import ProtectedRoute from '../shared/components/ProtectedRoute';
import SuperAdminLayout from '../shared/layouts/SuperAdminLayout';
import SchoolAdminLayout from '../shared/layouts/SchoolAdminLayout';
import TeacherLayout from '../shared/layouts/TeacherLayout';

import SuperAdminDashboard from '../features/super-admin/Dashboard';
import Schools from '../features/super-admin/Schools';
import SchoolAdmins from '../features/super-admin/SchoolAdmins';
import SchoolAdminTeacherAssignment from '../features/school-admin/Teachers';
import TeacherAccounts from '../features/school-admin/TeacherAccounts';
import SchoolAdminStudents from '../features/school-admin/Students';
import ClassCreator from '../features/school-admin/academic/ClassCreator';
import SchoolAdminExaminations from '../features/school-admin/Examinations';
import TeacherEnterMarks from '../features/teacher/EnterMarks';
import TeacherAssignedWork from '../features/teacher/AssignedWork';

function RoleFallback() {

    if (!isAuthenticated()) {
        return <Navigate to="/login" replace />;
    }

    const user = JSON.parse(localStorage.getItem('user') || 'null');

    if (user?.role === 'SUPER_ADMIN') {
        return <Navigate to="/super-admin/dashboard" replace />;
    }

    if (user?.role === 'SCHOOL_ADMIN') {
        return <Navigate to="/school-admin/classes" replace />;
    }

    if (user?.role === 'TEACHER') {
        return <Navigate to="/teacher/classes" replace />;
    }

    return <Navigate to="/unauthorized" replace />;
}

function AppRoutes() {
    return (
        <Routes>
            
            <Route path="/" element={<RoleFallback />} />
            <Route path="/login" element={<Login />} />
            
            <Route path="/unauthorized" element={<Unauthorized />} />

            <Route element={<ProtectedRoute allowedRoles={['SUPER_ADMIN']} />}>
                <Route path="/super-admin" element={<SuperAdminLayout />}>
                    <Route path="dashboard" element={<SuperAdminDashboard />} />
                    <Route path="schools" element={<Schools />} />
                    <Route path="school-admins" element={<SchoolAdmins />} />
                </Route>
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['SCHOOL_ADMIN']} />}>
                <Route path="/school-admin" element={<SchoolAdminLayout />}>
                    <Route path="dashboard" element={<Navigate to="/school-admin/classes" replace />} />
                    <Route path="students" element={<SchoolAdminStudents />} />
                    <Route path="classes" element={<ClassCreator />} />
                    <Route path="examinations" element={<SchoolAdminExaminations />} />
                    <Route path="create-teacher" element={<TeacherAccounts />} />
                    <Route path="teacher-assignment" element={<SchoolAdminTeacherAssignment />} />
                    <Route path="teachers" element={<Navigate to="/school-admin/teacher-assignment" replace />} />
                </Route>
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['TEACHER']} />}>
                <Route path="/teacher" element={<TeacherLayout />}>
                    <Route path="dashboard" element={<Navigate to="/teacher/classes" replace />} />
                    <Route path="marks" element={<TeacherEnterMarks />} />
                    <Route path="classes" element={<TeacherAssignedWork view="classes" />} />
                </Route>
            </Route>

            <Route path="*" element={<RoleFallback />} />
           

        </Routes>
    );
}

export default AppRoutes;
