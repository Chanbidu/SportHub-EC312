import React from 'react';
import { Routes, Route } from 'react-router-dom';

import Home from './pages/home.jsx'; 
import About from './pages/about.jsx'; 
import RedirectPage from "./pages/redirect.jsx";
export default function Web() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/redirect" element={<RedirectPage />} />
      <Route path="/about" element={<About />} />
    </Routes>
  );
}