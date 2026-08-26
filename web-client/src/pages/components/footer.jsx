import React from "react";
import { FaFacebook, FaInstagram, FaTwitter, FaYoutube } from "react-icons/fa";
import { Link } from "react-router-dom";
import "../style/homepage/footer.css";

export default function Footer() {
  return (
    <footer className="zosan-footer">
      <div className="footer-container">
        
        <div className="footer-grid">
          {/* Cột 1: Thông tin thương hiệu */}
          <div className="footer-col brand-col">
            <a className="footer-brand" href="/">
              <img src="/logo.png" alt="ZoSan Logo" className="footer-logo-img" />
              <div className="logo-container">
                <span className="brand-text">ZoSan</span>
                <span className="brand-subtext">Hệ sinh thái Thể thao O2O</span>
              </div>
            </a>
            <p className="contact-org">CÔNG TY CỔ PHẦN CÔNG NGHỆ ZOSAN</p>
            <p>Hotline: 0945 669 525</p>
            <p>Email: <a href="mailto:hello@zosan.vn">zosan@gmail.com</a></p>
            <p>Địa chỉ: Số 39 Trần Quang Diệu, Khóm 7, Phường An Xuyên, Thành phố Cà Mau</p>
            
            <div className="footer-social">
              <a href="#"><FaFacebook size={18} /></a>
              <a href="#"><FaInstagram size={18} /></a>
              <a href="#"><FaTwitter size={18} /></a>
              <a href="#"><FaYoutube size={18} /></a>
            </div>
          </div>

          {/* Cột 2: Về hệ thống */}
          <div className="footer-col">
            <h5>Về ZoSan</h5>
            <ul>
              <li><Link to="/about" state={{ tab: "gioi-thieu" }}>Giới thiệu nền tảng</Link></li>
              <li><Link to="/about" state={{ tab: "lien-he" }}>Liên hệ hợp tác</Link></li>
              <li><Link to="/about" state={{ tab: "Size" }}>Hướng dẫn chọn Size</Link></li>
              <li><Link to="/about" state={{ tab: "CSKH" }}>Chăm sóc khách hàng</Link></li>
            </ul>
          </div>

          {/* Cột 3: Dịch vụ & Khám phá */}
          <div className="footer-col">
            <h5>Khám phá</h5>
            <ul>
              <li><Link to="/products">Sản phẩm chính hãng</Link></li>
              <li><Link to="/booking">Đặt sân nhanh chóng</Link></li>
              <li><Link to="/community">Cộng đồng thể thao</Link></li>
              <li><Link to="/blog">Tin tức & Blog</Link></li>
            </ul>
          </div>

          {/* Cột 4: Chính sách */}
          <div className="footer-col">
            <h5>Chính sách chung</h5>
            <ul>
              <li><Link to="/about" state={{ tab: "bao-mat" }}>Chính sách bảo mật</Link></li>
              <li><Link to="/about" state={{ tab: "doi-tra" }}>Chính sách đổi trả</Link></li>
              <li><Link to="/about" state={{ tab: "gia" }}>Chính sách giá</Link></li>
              <li><Link to="/about" state={{ tab: "giao-hang" }}>Chính sách giao hàng</Link></li>
              <li><Link to="/about" state={{ tab: "thanh-toan" }}>Chính sách thanh toán & hoàn tiền</Link></li>
            </ul>
          </div>
        </div>

        {/* Phần đáy Footer */}
        <div className="footer-bottom">
          <p>© 2026 ZoSan. Đã đăng ký bản quyền.</p>
        </div>
        
      </div>
    </footer>
  );
}