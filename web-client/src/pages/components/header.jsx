import React, { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import "../style/homepage/navbar.css"; 
import AuthModal from "./loginModal.jsx";

export default function Header() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  // 1. Thêm State để theo dõi trạng thái cuộn chuột
  const [isScrolled, setIsScrolled] = useState(false);
  
  const location = useLocation();
  const isLightBg = location.pathname !== "/" 
  
  const navRef = useRef(null);
  const [indicatorStyle, setIndicatorStyle] = useState({ left: 0, width: 0, opacity: 0 });

  const updateIndicator = (element) => {
    if (element) {
      setIndicatorStyle({
        left: element.offsetLeft,
        width: element.offsetWidth,
        opacity: 1
      });
    }
  };

  // 2. Lắng nghe sự kiện cuộn chuột (Scroll Event Listener)
  useEffect(() => {
    const handleScroll = () => {
      // Nếu cuộn xuống quá 50px thì bật trạng thái scrolled
      if (window.scrollY > 50) {
        setIsScrolled(true);
      } else {
        setIsScrolled(false);
      }
    };

    // Gắn sự kiện lắng nghe khi component được mount
    window.addEventListener("scroll", handleScroll);
    
    // Dọn dẹp sự kiện khi component unmount
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Đưa thanh trượt về đúng tab "active"
  useEffect(() => {
    const activeLink = navRef.current?.querySelector(".nav-link.active");
    if (activeLink) {
      updateIndicator(activeLink);
    } else {
      setIndicatorStyle({ ...indicatorStyle, opacity: 0 }); 
    }
  }, [location.pathname]); 

  const handleMouseEnter = (e) => {
    updateIndicator(e.currentTarget);
  };

  const handleMouseLeave = () => {
    const activeLink = navRef.current?.querySelector(".nav-link.active");
    if (activeLink) {
      updateIndicator(activeLink);
    } else {
      setIndicatorStyle({ ...indicatorStyle, opacity: 0 });
    }
  };

  return (
    // 3. Kích hoạt class "scrolled" linh hoạt dựa trên State
    <header 
      className={`navbar ${isScrolled ? "scrolled" : ""}`} 
      data-navbar-bg={isLightBg ? "light" : "dark"}
    >
      <div className="container-fluid">
        
        {/* LOGO */}
        <Link to="/" className="navbar-brand">
          <img 
            src={isScrolled ? "/logo-dark.png" : "/logo.png"}
            alt="ZoSan Logo" 
            style={{ width: "36px", height: "36px", objectFit: "contain" }} 
          />
          <div className="logo-container">
            <span className="brand-text">ZoSan</span>
          </div>
        </Link>

        {/* MENU TRUNG TÂM (Chứa thanh trượt) */}
        <ul 
          className="navbar-nav nav-center" 
          ref={navRef} 
          onMouseLeave={handleMouseLeave}
        >
          <li className="nav-item">
            <Link 
              to="/" 
              className={`nav-link ${location.pathname === "/" ? "active" : ""}`}
              onMouseEnter={handleMouseEnter}
            >
              Trang chủ
            </Link>
          </li>
          <li className="nav-item">
            <Link 
              to="/products" 
              className={`nav-link ${location.pathname === "/products" ? "active" : ""}`}
              onMouseEnter={handleMouseEnter}
            >
              Sản phẩm
            </Link>
          </li>
          <li className="nav-item">
            <Link 
              to="/courts" 
              className={`nav-link ${location.pathname === "/courts" ? "active" : ""}`}
              onMouseEnter={handleMouseEnter}
            >
              Đặt sân
            </Link>
          </li>
          <li className="nav-item">
            <Link 
              to="/community" 
              className={`nav-link ${location.pathname === "/community" ? "active" : ""}`}
              onMouseEnter={handleMouseEnter}
            >
              Cộng đồng
            </Link>
          </li>
          <li className="nav-item">
            <Link 
              to="/about" 
              className={`nav-link ${location.pathname === "/about" ? "active" : ""}`}
              onMouseEnter={handleMouseEnter}
            >
              Giới thiệu
            </Link>
          </li>

          {/* THANH TRƯỢT (Nằm lơ lửng trong khu vực menu) */}
          <div className="nav-indicator" style={indicatorStyle}></div>
        </ul>

        {/* KHU VỰC NÚT BẤM BÊN PHẢI */}
        <ul className="navbar-nav nav-right">
          <li className="nav-item">
            <button className="btn-login" onClick={() => setIsModalOpen(true)}>
              Đăng nhập
            </button>
          </li>
        </ul>

      </div>

      <AuthModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </header>
  );
}