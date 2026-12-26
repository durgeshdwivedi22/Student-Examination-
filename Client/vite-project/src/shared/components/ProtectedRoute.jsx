import { Navigate, Outlet } from 'react-router-dom';
import { isAuthenticated } from '../utils/auth';

function ProtectedRoute({ allowedRoles = [] }) {

    if (!isAuthenticated()) {
        return <Navigate to="/login" replace />;
    }

    const user = JSON.parse(localStorage.getItem('user') || 'null');

    if (!user || !allowedRoles.includes(user.role)) {
        return <Navigate to="/unauthorized" replace />;
    }

    return <Outlet />;
}

export default ProtectedRoute;