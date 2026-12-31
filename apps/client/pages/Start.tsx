import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Home from './Home';

/** The first page: who is logged in goes to the dashboard. "/about" keeps showing the home page. */
const Start: React.FC = () => {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  return user ? <Navigate to="/dashboard" replace /> : <Home />;
};

export default Start;
