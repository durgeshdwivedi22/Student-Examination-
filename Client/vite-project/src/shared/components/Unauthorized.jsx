import { useNavigate } from 'react-router-dom';


function Unauthorized() {

    const navigate = useNavigate();

    return (
        <div className="unauthorized-container">

            <div className="unauthorized-card">

                <h1>403</h1>

                <h2>Access Denied</h2>

                <p>
                    Sorry! You don't have permission to access this page.
                    Please contact your administrator.
                </p>

                <button onClick={() => navigate('/login')}>
                    Back to Login
                </button>

            </div>

        </div>
    );
}

export default Unauthorized;