import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import AuthProvider from "./contexts/AuthProvider";
import Header from "./components/Header";
import ProtectedRoute from "./components/ProtectedRoute";
import Home from "./pages/Home";
import Login from "./pages/Login";
import SignUp from "./pages/SignUp";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import BookList from "./pages/BookList";
import BookForm from "./pages/BookForm";
import BookDetails from "./pages/BookDetails";
import NotFound from "./pages/NotFound";

function App() {
    return (
        <AuthProvider>
            <BrowserRouter>
                <Header />
                <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/signup" element={<SignUp />} />
                    <Route path="/forgot-password" element={<ForgotPassword />} />
                    <Route path="/reset-password" element={<ResetPassword />} />
                    <Route element={<ProtectedRoute />}>
                        <Route path="/books" element={<BookList />} />
                        <Route path="/books/new" element={<BookForm />} />
                        <Route path="/books/:id" element={<BookDetails />} />
                        <Route path="/books/:id/edit" element={<BookForm />} />
                    </Route>
                    <Route path="*" element={<NotFound />} />
                </Routes>
                <ToastContainer
                    position="bottom-right"
                    autoClose={3000}
                    theme="dark"
                    hideProgressBar={false}
                    closeOnClick
                />
            </BrowserRouter>
        </AuthProvider>
    );
}

export default App;
