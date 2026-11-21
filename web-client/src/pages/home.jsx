import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import Header from "./components/header.jsx";
import Footer from "./components/footer.jsx";
import AuthModal from "./components/loginModal.jsx";
import {
  ChevronLeft,
  ChevronRight,
  Play,
  Star,
  LayoutGrid,
  Feather,
  CircleDot,
  Trophy,
  Dumbbell,
  Heart,
  History,
  Tag,
  ArrowRight,
} from "lucide-react";
import "./style/home.css";

// Import ảnh trực tiếp từ src/assets — BẮT BUỘC với Vite.
import shoeImg from "../assets/shoe.png";
import racketImg from "../assets/racket.png";
import shirtImg from "../assets/shirt.png";
import shoe2Img from "../assets/shoe2.png";
import badmintonImg from "../assets/badminton.png";
import tennisImg from "../assets/tennis.png";
import fnbImg from "../assets/fnb.png";
import pkImg from "../assets/pickleball.png";
import bannerImg from "../assets/banner-large.png";
import ChatBox from "./components/ChatBox.jsx";
import HomeEcommerceShowcase from "./components/HomeEcommerceShowcase.jsx";
/* ------------------------------------------------------------------ */
/*  Dữ liệu mẫu — thay bằng dữ liệu thật / API của bạn                 */
/* ------------------------------------------------------------------ */

const productCards = [
  {
    brand: "LI-NING",
    name: "SHADOW 5",
    desc: "Giày chạy bộ nam",
    price: "2.590.000đ",
    rating: 4,
    reviews: 128,
    img: shoeImg,
  },
  {
    brand: "YONEX",
    name: "ASTROX 100 ZZ",
    desc: "Vợt cầu lông",
    price: "4.350.000đ",
    rating: 4,
    reviews: 96,
    img: racketImg,
  },
  {
    brand: "NIKE",
    name: "PRO DRI-FIT",
    desc: "Áo thể thao nam",
    price: "1.190.000đ",
    rating: 4,
    reviews: 75,
    img: shirtImg,
  },
  {
    brand: "ADIDAS",
    name: "Adizero Adios Pro 4",
    desc: "Giày chạy bộ nam",
    price: "5.333.000đ",
    rating: 5,
    reviews: 61,
    img: shoe2Img,
  },
];

const courtCards = [
  {
    name: "Sân cầu lông",
    status: "Còn trống",
    time: "19:00 - 21:00 | 20/05/2025",
    location: "Cụm sân B - Khu cầu lông",
    price: "150.000đ/giờ",
    img: badmintonImg,
  },
  {
    name: "Sân tennis",
    status: "Còn trống",
    time: "18:00 - 20:00 | 20/05/2025",
    location: "Cụm sân Khu A - Khu tennis",
    price: "200.000đ/giờ",
    img: tennisImg,
  },
  {
    name: "Sân Pickleball",
    status: "Còn trống",
    time: "17:00 - 19:00 | 20/05/2025",
    location: "Cụm sân D - Khu Pickleball",
    price: "180.000đ/giờ",
    img: pkImg,
  },
  {
    name: "Quầy F&B",
    status: "Đang phục vụ",
    time: "06:00 - 22:00 | Cả tuần",
    location: "Sảnh trung tâm",
    price: "Từ 25.000đ/món",
    img: fnbImg,
  },
];

const features = [
  { icon: Dumbbell, label: "Dụng cụ\nchính hãng" },
  { icon: History, label: "Đặt sân\nnhanh chóng" },
  { icon: LayoutGrid, label: "AI đề xuất\nthông minh" },
  { icon: Trophy, label: "Quản lý IoT\nhiệu quả" },
];

const stats = [
  { value: "100+", label: "Sản phẩm thể thao" },
  { value: "25+", label: "Hệ thống sân bãi O2O" },
  { value: "10k+", label: "Người dùng tin tưởng" },
];

/* ------------------------------------------------------------------ */
/*  Ring: xếp children quanh 1 vòng tròn ảo trong không gian 3D        */
/*  và cho cả vòng xoay đều bằng CSS animation                         */
/* ------------------------------------------------------------------ */

function Ring({ items, radius, duration, reverse, renderItem, cardWidth }) {
  const angleStep = 360 / items.length;
  // Kích thước vòng trụ sẽ lớn hơn quỹ đạo thẻ một chút để thẻ như nằm trên mặt trụ
  const cylinderSize = radius * 2 + 20;

  return (
    <div className="ring-viewport">
      {/* --- KHỐI HÌNH TRỤ ẢO (Tạo nắp trên, nắp dưới và thân kính) --- */}
      <div className="cylinder-glass">
        <div
          className="cylinder-rim rim-top"
          style={{ width: cylinderSize, height: cylinderSize }}
        ></div>
        <div
          className="cylinder-rim rim-bottom"
          style={{ width: cylinderSize, height: cylinderSize }}
        ></div>
        <div className="cylinder-body" style={{ width: cylinderSize }}></div>
      </div>

      {/* --- VÒNG XOAY THẺ SẢN PHẨM BÊN TRONG --- */}
      <div
        className="ring"
        style={{
          animation: `${reverse ? "spin-ccw" : "spin-cw"} ${duration}s linear infinite`,
        }}
      >
        {items.map((item, i) => (
          <div
            key={i}
            className="ring-card"
            style={{
              width: cardWidth,
              transform: `translate(-50%, -50%) rotateY(${i * angleStep}deg) translateZ(${radius}px)`,
            }}
          >
            {renderItem(item, i)}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Card renderers                                                     */
/* ------------------------------------------------------------------ */

function ProductCard({ brand, name, desc, price, rating, reviews, img }) {
  return (
    <div className="glass-card product-card">
      <span className="brand-tag">{brand}</span>
      <h4 className="product-name">{name}</h4>
      <p className="product-desc">{desc}</p>
      <div className="product-img">
        <img
          src={img}
          alt={name}
          onError={(e) => (e.currentTarget.style.opacity = 0)}
        />
      </div>
      <div className="product-footer">
        <span className="product-price">{price}</span>
        <span className="product-rating">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star
              key={i}
              size={12}
              className={i < rating ? "star-filled" : "star-empty"}
              fill={i < rating ? "currentColor" : "none"}
            />
          ))}
          <span className="rating-count">({reviews})</span>
        </span>
      </div>
    </div>
  );
}

function CourtCard({ name, status, time, location, price, img }) {
  return (
    <div
      className="glass-card court-card"
      style={
        img
          ? { backgroundImage: `url(${img})` }
          : {
              background:
                "linear-gradient(160deg, #0d3350 0%, #0a2038 55%, #071427 100%)",
            }
      }
    >
      <div className="court-overlay">
        <div className="court-header">
          <span className="court-name">{name}</span>
          {status && <span className="court-status">{status}</span>}
        </div>
        <div className="court-info">
          <p className="court-time">{time}</p>
          <p className="court-location">{location}</p>
          <div className="court-footer">
            <span className="court-price">{price}</span>
            <Link className="court-btn" to="/courts">Đặt ngay</Link>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Page                                                                */
/* ------------------------------------------------------------------ */

export default function Home() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  useEffect(() => {
    document.title = "SportHub - Hệ sinh thái Thể thao O2O";
  }, []);
  return (
    <main className="zosan-home">
      <Header />
      {/* ---------- Hero ---------- */}
      <section className="zosan-hero">
        <div className="hero-left">
          <h1>
            Kỷ nguyên mới
            <br />
            của thể thao
          </h1>
          <p className="hero-desc">
            Mua sắm, đặt sân, kết nối và quản lý thông minh.
          </p>
          <div className="action-buttons">
            <Link to="/products" className="btn-explore" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
              Khám phá ngay →
            </Link>
            <button
              className="btn-login-hero"
              onClick={() => setIsModalOpen(true)}
            >
              Đăng nhập
            </button>
          </div>

          <div className="feature-grid">
            {features.map((f, i) => (
              <div className="feature-item" key={i}>
                <span className="feature-icon">
                  <f.icon size={20} />
                </span>
                <span className="feature-label">
                  {f.label.split("\n").map((line, j) => (
                    <React.Fragment key={j}>
                      {line}
                      <br />
                    </React.Fragment>
                  ))}
                </span>
              </div>
            ))}
          </div>

          <div className="stats-row">
            {stats.map((s, i) => (
              <div className="stat-item" key={i}>
                <span className="stat-value">{s.value}</span>
                <span className="stat-label">{s.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ---------- Rotating cylinder rig ---------- */}
        <div className="hero-rig">
          <div className="rig-stack">
            <div className="rig-ring-block">
              <Ring
                items={[...productCards, ...productCards]}
                radius={240}
                duration={40}
                cardWidth={190}
                renderItem={(item) => <ProductCard {...item} />}
              />
            </div>

            <div className="rig-ring-block">
              <Ring
                items={[...courtCards, ...courtCards]}
                radius={280} // Tăng bán kính lên để thẻ không bị chồng lên nhau
                duration={50}
                reverse
                cardWidth={210}
                cardHeight={230}
                renderItem={(item) => <CourtCard {...item} />}
              />
            </div>
            <div className="rig-base" />
          </div>
        </div>
      </section>
      <HomeEcommerceShowcase />
      <section className="home-banner-section">
        <img src={bannerImg} alt="SportHub Banner" className="home-banner-img" />
      </section>
      <AuthModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
      <Footer />
      <ChatBox />
      {/* ---------- Keyframes ---------- */}
      <style>{`
        @keyframes spin-cw {
          from { transform: rotateY(0deg); }
          to   { transform: rotateY(360deg); }
        }
        @keyframes spin-ccw {
          from { transform: rotateY(360deg); }
          to   { transform: rotateY(0deg); }
        }
      `}</style>
    </main>
  );
}
