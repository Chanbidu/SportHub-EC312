import React, { useEffect, useState } from "react";

import {
  Camera,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Trash2,
  User,
  X,
} from "lucide-react";

import Header from "./components/header.jsx";
import Footer from "./components/footer.jsx";
import ChatBox from "./components/ChatBox.jsx";
import "./style/profile.css";

/* =========================================================
   API
   ========================================================= */

const API_BASE = "/api/profile";

/* =========================================================
   HELPERS
   ========================================================= */

function getInitials(firstName, lastName) {
  const parts = [firstName, lastName]
    .map((value) => String(value || "").trim())
    .filter(Boolean);

  if (!parts.length) {
    return "ZS";
  }

  return parts
    .slice(-2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function createFallbackAvatar(name) {
  return (
    "https://ui-avatars.com/api/?" +
    new URLSearchParams({
      name: name || "Người dùng SportHub",
      background: "05102b",
      color: "ffffff",
      bold: "true",
    }).toString()
  );
}

/*
 * Thông báo cho Header/UserDropdown rằng
 * thông tin user đã thay đổi.
 *
 * UserDropdown có thể lắng nghe event này
 * để gọi lại /api/auth/me.
 */
function notifyUserUpdated(userData) {
  window.dispatchEvent(
    new CustomEvent("zosan:user-updated", {
      detail: userData || null,
    }),
  );
}

/* =========================================================
   COMPONENT
   ========================================================= */

export default function Profile() {
  /* =======================================================
     USER
     ======================================================= */

  const [user, setUser] = useState(null);

  const [loading, setLoading] = useState(true);

  const [pageError, setPageError] = useState("");
  /* =======================================================
     ORDERS HISTORY STATE
     ======================================================= */
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(true);

  useEffect(() => {
    fetch('/api/orders', {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/json" }
    })
      .then(res => res.json())
      .then(data => {
        if (data?.success || Array.isArray(data?.data)) {
          setOrders(data.data || data);
        }
        setLoadingOrders(false);
      })
      .catch(err => {
        console.error("Lỗi tải lịch sử đơn hàng:", err);
        setLoadingOrders(false);
      });
  }, []);
  
  /* =======================================================
     PROFILE
     ======================================================= */

  const [firstName, setFirstName] = useState("");

  const [lastName, setLastName] = useState("");

  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [profileMessage, setProfileMessage] = useState(null);

  /* =======================================================
     PASSWORD
     ======================================================= */

  const [currentPassword, setCurrentPassword] = useState("");

  const [newPassword, setNewPassword] = useState("");

  const [confirmPassword, setConfirmPassword] = useState("");

  const [showCurrentPassword, setShowCurrentPassword] = useState(false);

  const [showNewPassword, setShowNewPassword] = useState(false);

  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const [passwordMessage, setPasswordMessage] = useState(null);

  /* =======================================================
     AVATAR
     ======================================================= */

  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const [avatarMessage, setAvatarMessage] = useState(null);

  const [avatarFailed, setAvatarFailed] = useState(false);

  /* =======================================================
     DELETE ACCOUNT
     ======================================================= */

  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const [deletePassword, setDeletePassword] = useState("");

  const [showDeletePassword, setShowDeletePassword] = useState(false);

  const [isDeleting, setIsDeleting] = useState(false);

  const [deleteError, setDeleteError] = useState("");

  /* =========================================================
     LOAD CURRENT USER
     ========================================================= */

  useEffect(() => {
    document.title = "Hồ sơ cá nhân - SportHub";

    let cancelled = false;

    async function loadProfile() {
      try {
        setLoading(true);
        setPageError("");

        const response = await fetch(`${API_BASE}/me`, {
          method: "GET",
          credentials: "include",
          headers: {
            Accept: "application/json",
          },
        });

        const data = await response.json().catch(() => ({}));

        if (cancelled) {
          return;
        }

        if (!response.ok || !data?.success || !data?.data) {
          setUser(null);

          setPageError(data?.message || "Bạn cần đăng nhập để xem hồ sơ.");

          return;
        }

        const currentUser = data.data;

        setUser(currentUser);

        setFirstName(currentUser.first_name || "");

        setLastName(currentUser.last_name || "");

        setAvatarFailed(false);
      } catch (error) {
        console.error("Profile load error:", error);

        if (!cancelled) {
          setPageError("Không thể tải thông tin tài khoản.");

          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadProfile();

    return () => {
      cancelled = true;
    };
  }, []);

  /* =========================================================
     USER DATA
     ========================================================= */

  const currentFirstName = user?.first_name || firstName || "";

  const currentLastName = user?.last_name || lastName || "";

  const fullName =
    `${currentFirstName} ${currentLastName}`.trim() || "Người dùng SportHub";

  const email = user?.email || "";

  const membership = user?.membership_tier || "Bronze";

  const loyaltyCoin = Number(user?.loyalty_coin || 0);

  const authProvider = user?.auth_provider || "local";

  const avatarUrl =
    typeof user?.avatar_url === "string" ? user.avatar_url.trim() : "";

  const initials = getInitials(currentFirstName, currentLastName);

  const fallbackAvatar = createFallbackAvatar(fullName);

  /* =========================================================
     RESET AVATAR ERROR WHEN URL CHANGES
     ========================================================= */

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl]);

  /* =========================================================
     PROFILE UPDATE
     ========================================================= */

  const handleProfileSubmit = async (event) => {
    event.preventDefault();

    setProfileMessage(null);

    const cleanFirstName = firstName.trim();

    const cleanLastName = lastName.trim();

    if (!cleanFirstName || !cleanLastName) {
      setProfileMessage({
        type: "error",
        text: "Vui lòng nhập đầy đủ họ và tên.",
      });

      return;
    }

    if (cleanFirstName.length > 100 || cleanLastName.length > 100) {
      setProfileMessage({
        type: "error",
        text: "Họ hoặc tên không được vượt quá 100 ký tự.",
      });

      return;
    }

    setIsSavingProfile(true);

    try {
      const response = await fetch(API_BASE, {
        method: "PUT",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          first_name: cleanFirstName,
          last_name: cleanLastName,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success) {
        throw new Error(data?.message || "Không thể cập nhật thông tin.");
      }

      const updatedUser = data?.data;

      setUser((current) => ({
        ...(current || {}),
        ...(updatedUser || {}),
        first_name: updatedUser?.first_name || cleanFirstName,
        last_name: updatedUser?.last_name || cleanLastName,
      }));

      setFirstName(updatedUser?.first_name || cleanFirstName);

      setLastName(updatedUser?.last_name || cleanLastName);

      setProfileMessage({
        type: "success",
        text: data.message || "Cập nhật thông tin thành công.",
      });

      notifyUserUpdated(updatedUser);
    } catch (error) {
      console.error("Update profile error:", error);

      setProfileMessage({
        type: "error",
        text:
          error instanceof Error
            ? error.message
            : "Không thể cập nhật thông tin.",
      });
    } finally {
      setIsSavingProfile(false);
    }
  };

  /* =========================================================
     AVATAR UPLOAD
     ========================================================= */

  const handleAvatarChange = async (event) => {
    const file = event.target.files?.[0];

    /*
     * Cho phép chọn lại cùng một file
     * sau khi upload.
     */
    event.target.value = "";

    if (!file) {
      return;
    }

    setAvatarMessage(null);

    /*
     * Validate MIME
     */
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if (!allowedTypes.includes(file.type)) {
      setAvatarMessage({
        type: "error",
        text: "Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.",
      });

      return;
    }

    /*
     * Max 5MB
     */
    if (file.size > 5 * 1024 * 1024) {
      setAvatarMessage({
        type: "error",
        text: "Ảnh đại diện không được vượt quá 5MB.",
      });

      return;
    }

    const formData = new FormData();

    formData.append("avatar_file", file);

    setIsUploadingAvatar(true);

    try {
      const response = await fetch(`${API_BASE}/avatar`, {
        method: "POST",
        credentials: "include",
        body: formData,
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success) {
        throw new Error(data?.message || "Không thể cập nhật ảnh đại diện.");
      }

      const updatedUser = data?.data;

      setUser((current) => ({
        ...(current || {}),
        ...(updatedUser || {}),
      }));

      setAvatarFailed(false);

      setAvatarMessage({
        type: "success",
        text: data.message || "Cập nhật ảnh đại diện thành công.",
      });

      notifyUserUpdated(updatedUser);
    } catch (error) {
      console.error("Avatar upload error:", error);

      setAvatarMessage({
        type: "error",
        text:
          error instanceof Error
            ? error.message
            : "Không thể cập nhật ảnh đại diện.",
      });
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  /* =========================================================
     CHANGE PASSWORD
     ========================================================= */

  const handlePasswordSubmit = async (event) => {
    event.preventDefault();

    setPasswordMessage(null);

    if (!currentPassword) {
      setPasswordMessage({
        type: "error",
        text: "Vui lòng nhập mật khẩu hiện tại.",
      });

      return;
    }

    if (newPassword.length < 8) {
      setPasswordMessage({
        type: "error",
        text: "Mật khẩu mới phải có ít nhất 8 ký tự.",
      });

      return;
    }

    if (newPassword.length > 255) {
      setPasswordMessage({
        type: "error",
        text: "Mật khẩu mới quá dài.",
      });

      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordMessage({
        type: "error",
        text: "Mật khẩu xác nhận không khớp.",
      });

      return;
    }

    setIsChangingPassword(true);

    try {
      const response = await fetch(`${API_BASE}/change-password`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
          confirm_password: confirmPassword,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success) {
        throw new Error(data?.message || "Không thể đổi mật khẩu.");
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");

      setShowCurrentPassword(false);

      setShowNewPassword(false);

      setShowConfirmPassword(false);

      setPasswordMessage({
        type: "success",
        text: data.message || "Đổi mật khẩu thành công.",
      });
    } catch (error) {
      console.error("Change password error:", error);

      setPasswordMessage({
        type: "error",
        text:
          error instanceof Error ? error.message : "Không thể đổi mật khẩu.",
      });
    } finally {
      setIsChangingPassword(false);
    }
  };

  /* =========================================================
     DELETE ACCOUNT
     ========================================================= */

  const handleDeleteAccount = async (event) => {
    event.preventDefault();

    setDeleteError("");

    if (!deletePassword) {
      setDeleteError("Vui lòng nhập mật khẩu xác nhận.");

      return;
    }

    setIsDeleting(true);

    try {
      const response = await fetch(`${API_BASE}/delete`, {
        method: "DELETE",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          password: deletePassword,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success) {
        throw new Error(data?.message || "Không thể xóa tài khoản.");
      }

      /*
       * Xóa user local.
       */
      setUser(null);

      /*
       * Báo cho Header/UserDropdown.
       */
      notifyUserUpdated(null);

      /*
       * Về homepage.
       */
      window.location.replace("/");
    } catch (error) {
      console.error("Delete account error:", error);

      setDeleteError(
        error instanceof Error ? error.message : "Không thể xóa tài khoản.",
      );
    } finally {
      setIsDeleting(false);
    }
  };

  /* =========================================================
     CLOSE DELETE MODAL
     ========================================================= */

  const closeDeleteModal = () => {
    if (isDeleting) {
      return;
    }

    setShowDeleteModal(false);

    setDeletePassword("");

    setDeleteError("");

    setShowDeletePassword(false);
  };

  /* =========================================================
     ESC CLOSE DELETE MODAL
     ========================================================= */

  useEffect(() => {
    if (!showDeleteModal) {
      return undefined;
    }

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        closeDeleteModal();
      }
    };

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [showDeleteModal, isDeleting]);

  /* =========================================================
     AVATAR RENDER
     ========================================================= */

  const renderAvatar = (className) => {
    /*
     * Có avatar thật.
     */
    if (avatarUrl && !avatarFailed) {
      return (
        <img
          src={avatarUrl}
          alt={`Ảnh đại diện ${fullName}`}
          className={className}
          onError={() => {
            setAvatarFailed(true);
          }}
        />
      );
    }

    /*
     * Fallback avatar.
     */
    return (
      <div
        className={`${className} profile-avatar-fallback`}
        aria-label={`Ảnh đại diện ${fullName}`}
      >
        {initials || "ZS"}
      </div>
    );
  };

  /* =========================================================
     LOADING
     ========================================================= */

  if (loading) {
    return (
      <>
        <Header />

        <main className="profile-page">
          <div className="profile-loading">
            <div className="profile-loading-spinner" />

            <p>Đang tải hồ sơ...</p>
          </div>
        </main>

        <Footer />
      </>
    );
  }

  /* =========================================================
     AUTH REQUIRED
     ========================================================= */

  if (!user) {
    return (
      <>
        <Header />

        <main className="profile-page">
          <section className="profile-auth-required">
            <div className="profile-auth-icon">
              <ShieldCheck size={30} />
            </div>

            <h1>Cần đăng nhập</h1>

            <p>
              {pageError ||
                "Vui lòng đăng nhập vào SportHub để xem và quản lý hồ sơ cá nhân."}
            </p>

            <button
              type="button"
              className="profile-primary-button profile-auth-button"
              onClick={() => window.location.replace("/")}
            >
              Về trang chủ
            </button>
          </section>
        </main>

        <Footer />
      </>
    );
  }

  /* =========================================================
     MAIN PAGE
     ========================================================= */

  return (
    <>
      <Header />

      <main className="profile-page">
        {/* ===================================================
            PAGE HEADER
        ==================================================== */}

        <section className="profile-page-header">
          <div>
            <span className="profile-eyebrow">TÀI KHOẢN SPORTHUB</span>

            <h1 className="profile-title">Hồ sơ cá nhân</h1>

            <p className="profile-subtitle">
              Cập nhật thông tin cá nhân và quản lý các thiết lập bảo mật tài
              khoản.
            </p>
          </div>
        </section>

        {/* ===================================================
            PROFILE CARD
        ==================================================== */}

        <section className="profile-card">
          {/* =================================================
              SIDEBAR
          ================================================== */}

          <aside className="profile-sidebar">
            <div className="profile-overview-card">
              {/* Avatar */}

              <div className="profile-avatar-container">
                {renderAvatar("profile-avatar")}

                <label
                  className="profile-avatar-overlay"
                  htmlFor="profile-avatar-file"
                  title={
                    isUploadingAvatar
                      ? "Đang tải ảnh..."
                      : "Thay đổi ảnh đại diện"
                  }
                >
                  <Camera size={17} />

                  <span>{isUploadingAvatar ? "Đang tải..." : "Thay đổi"}</span>
                </label>

                <input
                  id="profile-avatar-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="profile-avatar-input"
                  onChange={handleAvatarChange}
                  disabled={isUploadingAvatar}
                />
              </div>

              {/* Avatar message */}

              {avatarMessage && (
                <div
                  className={`profile-message ${
                    avatarMessage.type === "success" ? "success" : "error"
                  }`}
                >
                  {avatarMessage.type === "success" ? (
                    <CheckCircle2 size={15} />
                  ) : (
                    <X size={15} />
                  )}

                  <span>{avatarMessage.text}</span>
                </div>
              )}

              {/* Identity */}

              <h2 className="profile-overview-name">{fullName}</h2>

              <p className="profile-overview-email">{email}</p>
              
              {/* Membership */}

              <div className="profile-membership">
                <div className="profile-membership-icon">
                  <Crown size={16} />
                </div>

                <div>
                  <span>Hạng thành viên</span>

                  <strong>{membership}</strong>
                </div>
              </div>

              {/* Loyalty */}

              <div className="profile-loyalty">
                <span>SportHub Coin</span>

                <strong>{loyaltyCoin.toLocaleString("vi-VN")}</strong>
              </div>

              {/* Provider */}

              <div className="profile-provider">
                <span>Phương thức đăng nhập</span>

                <strong>
                  {authProvider === "google" ? "Google" : "Email & mật khẩu"}
                </strong>
              </div>
            </div>
          </aside>
              
          {/* =================================================
              MAIN
          ================================================== */}

          <section className="profile-main">
           {/* =================================================
                PERSONAL INFORMATION
            ================================================== */}

            <div className="profile-section">
              <div className="profile-section-heading">
                <div>
                  <h2>Thông tin cá nhân</h2>

                  <p>Cập nhật thông tin hiển thị trên hệ thống SportHub.</p>
                </div>

                <div className="profile-section-icon">
                  <User size={20} />
                </div>
              </div>

              {profileMessage && (
                <div
                  className={`profile-message ${
                    profileMessage.type === "success" ? "success" : "error"
                  }`}
                >
                  {profileMessage.type === "success" ? (
                    <CheckCircle2 size={17} />
                  ) : (
                    <X size={17} />
                  )}

                  <span>{profileMessage.text}</span>
                </div>
              )}

              <form className="profile-form" onSubmit={handleProfileSubmit}>
                <div className="profile-form-row">
                  <div className="profile-form-group">
                    <label htmlFor="last-name">Họ</label>

                    <input
                      id="last-name"
                      type="text"
                      value={lastName}
                      onChange={(event) => setLastName(event.target.value)}
                      placeholder="Nhập họ"
                      maxLength={100}
                      autoComplete="family-name"
                      required
                      disabled={isSavingProfile}
                    />
                  </div>

                  <div className="profile-form-group">
                    <label htmlFor="first-name">Tên</label>

                    <input
                      id="first-name"
                      type="text"
                      value={firstName}
                      onChange={(event) => setFirstName(event.target.value)}
                      placeholder="Nhập tên"
                      maxLength={100}
                      autoComplete="given-name"
                      required
                      disabled={isSavingProfile}
                    />
                  </div>
                </div>

                <div className="profile-form-group">
                  <label htmlFor="profile-email">Email</label>

                  <div className="profile-input-with-icon">
                    <Mail size={17} />

                    <input
                      id="profile-email"
                      type="email"
                      value={email}
                      readOnly
                    />
                  </div>

                  <span className="profile-input-helper">
                    Email dùng để đăng nhập và nhận thông báo từ SportHub.
                  </span>
                </div>

                <div className="profile-form-group">
                  <label htmlFor="profile-address">Địa chỉ giao hàng mặc định</label>

                  <input
                    id="profile-address"
                    type="text"
                    placeholder="Nhập địa chỉ nhận hàng của bạn (Số nhà, đường, phường/xã...)"
                    disabled={isSavingProfile}
                  />
                </div>

                <div className="profile-form-actions">
                  <button
                    type="submit"
                    className="profile-primary-button"
                    disabled={isSavingProfile}
                  >
                    {isSavingProfile ? "Đang lưu..." : "Lưu thay đổi"}
                  </button>
                </div>
              </form>
            </div>

            <div className="profile-divider" />
             {/* =================================================
            LỊCH SỬ ĐƠN HÀNG
        ================================================== */}
        <div className="profile-section">
          <div className="profile-section-heading">
            <div>
              <h2>Lịch sử đơn hàng</h2>
              <p>Theo dõi trạng thái và lịch sử mua sắm của bạn trên SportHub.</p>
            </div>
          </div>

         {loadingOrders ? (
            <p className="text-gray-500 py-4">Đang tải lịch sử đơn hàng...</p>
          ) : !Array.isArray(orders) || orders.length === 0 ? (
            <div className="bg-gray-50 p-6 rounded-lg text-center text-gray-500">
              Bạn chưa có đơn hàng nào. Hãy khám phá sản phẩm và mua sắm ngay nhé!
            </div>
          ) : (
            <div className="overflow-x-auto mt-4">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b text-gray-600 text-sm">
                    <th className="py-3 px-4">Mã đơn hàng</th>
                    <th className="py-3 px-4">Ngày đặt</th>
                    <th className="py-3 px-4">Tổng tiền</th>
                    <th className="py-3 px-4">Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {/* Sử dụng cú pháp ép mảng an toàn tuyệt đối */}
                  {(Array.isArray(orders) ? orders : []).map((order) => (
                    <tr key={order.order_id || order.id} className="border-b hover:bg-gray-50 text-sm">
                      <td className="py-3 px-4 font-medium">#{order.order_id || order.id}</td>
                      <td className="py-3 px-4 text-gray-500">{order.created_at || 'N/A'}</td>
                      <td className="py-3 px-4 font-semibold text-blue-900">
                        {Number(order.total_amount || order.total || 0).toLocaleString("vi-VN")} đ
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                          {order.status || 'Đang xử lý'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="profile-divider" /> 
            {/* =================================================
                PASSWORD
            ================================================== */}

            <div className="profile-section">
              <div className="profile-section-heading">
                <div>
                  <h2>Cài đặt mật khẩu</h2>

                  <p>Đổi mật khẩu định kỳ để bảo vệ tài khoản của bạn.</p>
                </div>

                <div className="profile-section-icon">
                  <LockKeyhole size={20} />
                </div>
              </div>

              {passwordMessage && (
                <div
                  className={`profile-message ${
                    passwordMessage.type === "success" ? "success" : "error"
                  }`}
                >
                  {passwordMessage.type === "success" ? (
                    <CheckCircle2 size={17} />
                  ) : (
                    <X size={17} />
                  )}

                  <span>{passwordMessage.text}</span>
                </div>
              )}

              <form className="profile-form" onSubmit={handlePasswordSubmit}>
                {/* Current password */}

                <div className="profile-form-group">
                  <label htmlFor="current-password">Mật khẩu hiện tại</label>

                  <div className="profile-password-wrapper">
                    <input
                      id="current-password"
                      type={showCurrentPassword ? "text" : "password"}
                      value={currentPassword}
                      onChange={(event) =>
                        setCurrentPassword(event.target.value)
                      }
                      placeholder="Nhập mật khẩu hiện tại"
                      autoComplete="current-password"
                      required
                      disabled={isChangingPassword}
                    />

                    <button
                      type="button"
                      className="profile-password-toggle"
                      onClick={() => setShowCurrentPassword((value) => !value)}
                      aria-label={
                        showCurrentPassword
                          ? "Ẩn mật khẩu"
                          : "Hiển thị mật khẩu"
                      }
                    >
                      {showCurrentPassword ? (
                        <EyeOff size={18} />
                      ) : (
                        <Eye size={18} />
                      )}
                    </button>
                  </div>
                </div>

                {/* New password */}

                <div className="profile-form-group">
                  <label htmlFor="new-password">Mật khẩu mới</label>

                  <div className="profile-password-wrapper">
                    <input
                      id="new-password"
                      type={showNewPassword ? "text" : "password"}
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      placeholder="Ít nhất 8 ký tự"
                      minLength={8}
                      maxLength={255}
                      autoComplete="new-password"
                      required
                      disabled={isChangingPassword}
                    />

                    <button
                      type="button"
                      className="profile-password-toggle"
                      onClick={() => setShowNewPassword((value) => !value)}
                      aria-label={
                        showNewPassword ? "Ẩn mật khẩu" : "Hiển thị mật khẩu"
                      }
                    >
                      {showNewPassword ? (
                        <EyeOff size={18} />
                      ) : (
                        <Eye size={18} />
                      )}
                    </button>
                  </div>
                </div>

                {/* Confirm */}

                <div className="profile-form-group">
                  <label htmlFor="confirm-password">Xác nhận mật khẩu</label>

                  <div className="profile-password-wrapper">
                    <input
                      id="confirm-password"
                      type={showConfirmPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(event) =>
                        setConfirmPassword(event.target.value)
                      }
                      placeholder="Nhập lại mật khẩu"
                      minLength={8}
                      maxLength={255}
                      autoComplete="new-password"
                      required
                      disabled={isChangingPassword}
                    />

                    <button
                      type="button"
                      className="profile-password-toggle"
                      onClick={() => setShowConfirmPassword((value) => !value)}
                      aria-label={
                        showConfirmPassword
                          ? "Ẩn mật khẩu"
                          : "Hiển thị mật khẩu"
                      }
                    >
                      {showConfirmPassword ? (
                        <EyeOff size={18} />
                      ) : (
                        <Eye size={18} />
                      )}
                    </button>
                  </div>
                </div>

                <div className="profile-form-actions">
                  <button
                    type="submit"
                    className="profile-primary-button"
                    disabled={isChangingPassword}
                  >
                    {isChangingPassword
                      ? "Đang cập nhật..."
                      : "Cập nhật mật khẩu"}
                  </button>
                </div>
              </form>
            </div>

            <div className="profile-divider" />

            {/* =================================================
                GOOGLE
            ================================================== */}

            <div className="profile-section">
              <div className="profile-connect-row">
                <div className="profile-section-heading profile-connect-heading">
                  <div>
                    <h2>Liên kết tài khoản Google</h2>

                    <p>
                      Sử dụng Google để đăng nhập SportHub nhanh chóng và thuận
                      tiện hơn.
                    </p>
                  </div>
                </div>

                {authProvider === "google" ? (
                  <div className="profile-google-connected">
                    <img
                      src="/google-logo.png"
                      alt="Google"
                      className="profile-google-logo"
                    />

                    <CheckCircle2 size={17} />

                    <span>Đã liên kết</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="profile-google-button"
                    onClick={() => {
                      /*
                       * Chưa có endpoint link Google
                       * riêng trong backend hiện tại.
                       */
                      setProfileMessage({
                        type: "error",
                        text: "Chức năng liên kết Google chưa được bật trên backend.",
                      });
                    }}
                  >
                    <img
                      src="/google-logo.png"
                      alt="Google"
                      className="profile-google-logo"
                    />

                    <span>Kết nối Google</span>
                  </button>
                )}
              </div>
            </div>

            <div className="profile-divider" />

            {/* =================================================
                DANGER ZONE
            ================================================== */}

            <div className="profile-danger-zone">
              <div className="profile-danger-content">
                <div className="profile-danger-icon">
                  <Trash2 size={20} />
                </div>

                <div>
                  <h2>Xóa tài khoản</h2>

                  <p>
                    Xóa vĩnh viễn tài khoản SportHub và toàn bộ dữ liệu liên quan.
                    Hành động này không thể hoàn tác.
                  </p>
                </div>
              </div>

              <button
                type="button"
                className="profile-danger-button"
                onClick={() => {
                  setDeletePassword("");
                  setDeleteError("");
                  setShowDeletePassword(false);
                  setShowDeleteModal(true);
                }}
              >
                Xóa tài khoản
              </button>
            </div>
          </section>
        </section>
      </main>

      {/* =====================================================
          DELETE MODAL
      ====================================================== */}

      {showDeleteModal && (
        <div
          className="profile-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeDeleteModal();
            }
          }}
        >
          <div
            className="profile-delete-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-title"
          >
            <button
              type="button"
              className="profile-modal-close"
              onClick={closeDeleteModal}
              aria-label="Đóng"
              disabled={isDeleting}
            >
              <X size={19} />
            </button>

            <div className="profile-delete-icon">
              <Trash2 size={22} />
            </div>

            <h2 id="delete-account-title">Xác nhận xóa tài khoản</h2>

            <p>
              Tài khoản và dữ liệu liên quan sẽ bị xóa vĩnh viễn. Bạn không thể
              khôi phục sau khi xác nhận.
            </p>

            {deleteError && (
              <div className="profile-message error">
                <X size={17} />

                <span>{deleteError}</span>
              </div>
            )}

            <form onSubmit={handleDeleteAccount}>
              <div className="profile-form-group">
                <label htmlFor="delete-password">
                  Nhập mật khẩu để xác nhận
                </label>

                <div className="profile-password-wrapper">
                  <input
                    id="delete-password"
                    type={showDeletePassword ? "text" : "password"}
                    value={deletePassword}
                    onChange={(event) => setDeletePassword(event.target.value)}
                    placeholder="Mật khẩu của bạn"
                    autoComplete="current-password"
                    required
                    disabled={isDeleting}
                  />

                  <button
                    type="button"
                    className="profile-password-toggle"
                    onClick={() => setShowDeletePassword((value) => !value)}
                    aria-label={
                      showDeletePassword ? "Ẩn mật khẩu" : "Hiển thị mật khẩu"
                    }
                    disabled={isDeleting}
                  >
                    {showDeletePassword ? (
                      <EyeOff size={18} />
                    ) : (
                      <Eye size={18} />
                    )}
                  </button>
                </div>
              </div>

              <div className="profile-modal-actions">
                <button
                  type="button"
                  className="profile-secondary-button"
                  onClick={closeDeleteModal}
                  disabled={isDeleting}
                >
                  Hủy bỏ
                </button>

                <button
                  type="submit"
                  className="profile-danger-confirm"
                  disabled={isDeleting}
                >
                  {isDeleting ? "Đang xóa..." : "Xác nhận xóa"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Footer />
      <ChatBox />
    </>
  );
}
