import { Outlet } from 'react-router-dom';
import RoleLayout from '../components/RoleLayout';

const links = [
    { to: 'classes', label: 'My Assigned Classes' },
    { to: 'marks', label: 'Student Marks Entry' }
];

function TeacherLayout() {
    return (
        <RoleLayout title="Teacher" basePath="/teacher" links={links}>
            <Outlet />
        </RoleLayout>
    );
}

export default TeacherLayout;