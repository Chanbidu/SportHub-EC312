import React, { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import "./style/about.css"; 
import Header from "./components/header.jsx";
import Footer from "./components/footer.jsx";

// Định nghĩa các tab
const TABS = [
  { id: "gioi-thieu", label: "Giới thiệu" },
  { id: "lien-he", label: "Liên hệ hợp tác" },
  { id: "bao-mat", label: "Chính sách bảo mật" },
  { id: "doi-tra", label: "Chính sách đổi trả" },
  { id: "gia", label: "Chính sách giá" },
  { id: "giao-hang", label: "Chính sách giao hàng" },
  { id: "thanh-toan", label: "Chính sách thanh toán & hoàn tiền" },
  { id: "Size", label: "Hướng dẫn chọn size Nam & Nữ" },
  { id: "CSKH", label: "Chăm sóc khách hàng" },
];

export default function AboutPage() {
  const location = useLocation();
  const [activeTab, setActiveTab] = useState("gioi-thieu");
  const [isTocOpen, setIsTocOpen] = useState(true);

  // Lắng nghe tín hiệu chuyển tab từ Footer
  useEffect(() => {
    if (location.state && location.state.tab) {
      setActiveTab(location.state.tab);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [location.state]);

  useEffect(() => {
    // Đổi title tự động theo tab
    const currentTab = TABS.find(t => t.id === activeTab);
    document.title = `${currentTab ? currentTab.label : "Giới thiệu"} - ZoSan`;
  }, [activeTab]);

  // Hàm cuộn mượt đến các thẻ tiêu đề
  const scrollToSection = (e, id) => {
    e.preventDefault();
    const element = document.getElementById(id);
    if (element) {
      const y = element.getBoundingClientRect().top + window.pageYOffset - 100;
      window.scrollTo({ top: y, behavior: "smooth" });
    }
  };

  // Khối nội dung động dựa theo Tab
  const renderContent = () => {
    switch (activeTab) {
      case "gioi-thieu":
        return (
          <>
            <p style={{ fontSize: "1.1rem", lineHeight: "1.8", color: "#1e293b" }}>
              Chào mừng bạn đến với <strong>ZoSan</strong> – nơi đam mê thể thao không chỉ dừng lại ở những giọt mồ hôi trên sân tập, mà còn là một phong cách sống hiện đại, thông minh và đầy kết nối.
            </p>
            <p>
              Sinh ra từ chính những "điểm đau" của người yêu thể thao (khó khăn trong việc đặt sân, thiếu đối thủ, hay mua phải dụng cụ kém chất lượng), ZoSan tự hào là <strong>Hệ sinh thái thể thao O2O toàn diện hàng đầu</strong> tại Việt Nam.
            </p>

            <h2 id="sec-0">1. Câu chuyện và Sứ mệnh</h2>
            <p>
              Chúng tôi tin rằng thể thao là ngôn ngữ chung kết nối mọi người. Tuy nhiên, rào cản về cơ sở vật chất và thông tin đang làm giảm đi ngọn lửa đam mê đó. Sứ mệnh của ZoSan là <strong>"Xóa bỏ mọi rào cản - Khơi dậy chất thể thao trong bạn"</strong> thông qua việc số hóa toàn diện trải nghiệm từ trực tuyến đến thực địa.
            </p>

            <h2 id="sec-1">2. Hệ sinh thái ZoSan có gì đặc biệt?</h2>
            <p>Không chỉ là một ứng dụng đặt sân thông thường, ZoSan là sự kết hợp hoàn hảo giữa công nghệ lõi và chuỗi cung ứng trực tiếp:</p>
            <ul>
              <li><strong>Smart Booking:</strong> Hệ thống 25+ sân tập chất lượng cao được quản lý 100% bằng công nghệ IoT. Khi đến giờ đặt của bạn, hệ thống sẽ tự động cấp mã QR để mở khóa cửa, đồng thời kích hoạt hệ thống đèn chiếu sáng và điều hòa một cách hoàn toàn tự động.</li>
              <li><strong>ZoSan Store:</strong> Hơn 100+ mặt hàng quần áo và dụng cụ thể thao cao cấp. Với mô hình D2C, chúng tôi loại bỏ hoàn toàn các khâu trung gian, mang sản phẩm từ nhà máy đến thẳng tay bạn với mức giá và chất lượng tốt nhất.</li>
              <li><strong>Cộng đồng & AI matching:</strong> Ứng dụng trí tuệ nhân tạo để phân tích trình độ, vị trí địa lý và thời gian rảnh, từ đó tự động đề xuất đối thủ hoặc đội chơi phù hợp, đảm bảo bạn không bao giờ phải ra sân một mình.</li>
            </ul>

            <h2 id="sec-2">3. Lời cam kết từ đội ngũ</h2>
            <p>
              Tại ZoSan, công nghệ chỉ là công cụ, trải nghiệm của bạn mới là đích đến. Chúng tôi cam kết mang lại sự minh bạch tuyệt đối trong mọi giao dịch, duy trì chất lượng cơ sở vật chất ở tiêu chuẩn cao nhất, và một dịch vụ chăm sóc khách hàng "Say YES" sẵn sàng hỗ trợ bạn 16h/ngày.
            </p>
          </>
        );

      case "lien-he":
        return (
          <>
            <p>
              ZoSan luôn mở rộng cánh cửa chào đón những người bạn mới, những đối tác chung tầm nhìn và tất cả các khách hàng có chung niềm đam mê thể thao. Dù bạn cần hỗ trợ dịch vụ hay muốn vươn xa hơn cùng chúng tôi, hãy lên tiếng – ZoSan luôn lắng nghe!
            </p>

            <h2 id="sec-0">1. Thông tin liên hệ chung</h2>
            <p>Dành cho khách hàng cần hỗ trợ lịch đặt sân, đổi trả sản phẩm hoặc giải đáp thắc mắc dịch vụ:</p>
            <table className="info-table">
              <tbody>
                <tr><th>Hotline CSKH</th><td><strong>0945 669 525</strong> (Phục vụ từ 6:00 - 22:00, T2 - CN)</td></tr>
                <tr><th>Email hỗ trợ</th><td>ZoSan@gmail.com</td></tr>
                <tr><th>Văn phòng đại diện</th><td>Số 39, Trần Quang Diệu, Khóm 7, Phường An Xuyên, Thành phố Cà Mau, tỉnh Cà Mau</td></tr>
              </tbody>
            </table>

            <h2 id="sec-1">2. Dành cho Đối tác & Chủ sân bãi</h2>
            <p>
              Bạn đang sở hữu một cụm sân thể thao và muốn tối ưu hóa doanh thu? Bạn là nhà phân phối dụng cụ thể thao chính gốc? Hãy trở thành một phần của hệ sinh thái O2O ZoSan để cùng nhau bứt phá:
            </p>
            <ul>
              <li><strong>Đối với chủ cơ sở sân bãi:</strong> ZoSan cung cấp giải pháp quản lý tự động bằng hệ thống IoT (khóa thông minh, bật/tắt điện nước theo lịch). Hợp tác với chúng tôi giúp bạn giảm thiểu đến 80% chi phí vận hành nhân sự và lấp đầy các khung giờ trống thông qua tệp khách hàng khổng lồ của nền tảng.</li>
              <li><strong>Đối với thương hiệu & Nhà cung cấp:</strong> Trở thành đối tác bán lẻ trên ZoSan Store để phân phối sản phẩm chính hãng, tiếp cận trực tiếp hàng ngàn người chơi thể thao mục tiêu mỗi ngày.</li>
            </ul>
            <div style={{ backgroundColor: "#f8fafc", padding: "16px", borderLeft: "4px solid #05102b", marginTop: "16px" }}>
              <em>Vui lòng gửi hồ sơ năng lực hoặc đề xuất hợp tác trực tiếp về Email: <strong>partner@zosan.vn</strong>. Đội ngũ phát triển đối tác (Tech/Platform) của chúng tôi sẽ thẩm định và liên hệ lại với bạn trong vòng 24 giờ làm việc.</em>
            </div>

            <h2 id="sec-2">3. Trở thành Đại sứ Cộng đồng</h2>
            <p>
              Nếu bạn là một vận động viên, KOL/KOC trong lĩnh vực thể thao và yêu thích sứ mệnh của ZoSan, đừng ngần ngại liên hệ với chúng tôi để cùng nhau xây dựng các chiến dịch lan tỏa năng lượng tích cực đến giới trẻ Việt Nam.
            </p>
          </>
        );

      case "bao-mat":
        return (
          <>
            <p>
              ZoSan cam kết bảo vệ quyền riêng tư của bạn. Chính sách Bảo mật này giải thích cách thông tin cá nhân của bạn được thu thập, sử dụng và tiết lộ bởi hệ thống ZoSan.
            </p>
            <p>
              Chính sách bảo mật này áp dụng cho website, cùng với ứng dụng ZoSan. Bằng việc truy cập hoặc sử dụng dịch vụ của chúng tôi, bạn xác nhận rằng bạn đã đọc, hiểu và đồng ý với việc chúng tôi thu thập, lưu trữ, sử dụng và tiết lộ thông tin cá nhân của bạn như mô tả trong chính sách bảo mật này và trong Điều khoản Sử dụng.
            </p>

            <h2 id="sec-0">1. Định nghĩa và thuật ngữ chính</h2>
            <p>Để giải thích rõ ràng trong Chính sách Bảo mật này, mỗi khi các thuật ngữ sau được nhắc đến, chúng sẽ được hiểu như sau:</p>
            <ul>
              <li><strong>Công ty:</strong> Chỉ nền tảng hệ sinh thái thể thao ZoSan, đơn vị chịu trách nhiệm đối với thông tin của bạn.</li>
              <li><strong>Khách hàng:</strong> Cá nhân hoặc tổ chức đăng ký tài khoản để sử dụng Dịch vụ của ZoSan.</li>
              <li><strong>Dịch vụ:</strong> Các tiện ích được cung cấp bởi ZoSan như mô tả trong điều khoản liên quan và trên nền tảng này.</li>
              <li><strong>Dữ liệu cá nhân:</strong> Bất kỳ thông tin nào cho phép nhận diện một cá nhân, trực tiếp hoặc gián tiếp.</li>
              <li><strong>Thiết bị:</strong> Bất kỳ thiết bị nào có kết nối Internet như điện thoại, máy tính bảng, máy tính dùng để truy cập ZoSan.</li>
              <li><strong>Dịch vụ bên thứ ba:</strong> Các đơn vị quảng cáo, đối tác tiếp thị, chủ sân bãi hoặc những bên cung cấp sản phẩm/dịch vụ liên kết.</li>
              <li><strong>Cookie:</strong> Lượng dữ liệu nhỏ được tạo ra và lưu trong trình duyệt của bạn để nhận diện, ghi nhớ thông tin ưu tiên.</li>
            </ul>

            <h2 id="sec-1">2. Chúng tôi thu thập thông tin gì?</h2>
            <p>Chúng tôi thu thập thông tin khi bạn truy cập website & ứng dụng, đăng ký tài khoản, đặt lịch sân, mua sắm sản phẩm, hoặc điền vào các biểu mẫu. Thông tin bao gồm:</p>
            <ul>
              <li>Họ tên / Tên đăng nhập</li>
              <li>Số điện thoại liên hệ</li>
              <li>Địa chỉ email</li>
              <li>Địa chỉ giao hàng / thanh toán</li>
              <li>Độ tuổi / Trình độ thể thao (để AI đề xuất đối thủ phù hợp)</li>
              <li>Mật khẩu</li>
            </ul>

            <h2 id="sec-2">3. Nguồn thu thập thông tin từ Bên thứ ba</h2>
            <ul>
              <li><strong>Từ mạng xã hội:</strong> Nếu bạn liên kết tài khoản mạng xã hội để đăng nhập, chúng tôi có thể thu thập các thông tin công khai từ các trang mạng đó theo cài đặt quyền riêng tư của bạn.</li>
              <li><strong>Từ đối tác dịch vụ:</strong> Chúng tôi có thể nhận thông tin từ các cổng thanh toán hoặc đơn vị phòng chống gian lận tự động khi bạn thực hiện các giao dịch trên hệ thống.</li>
            </ul>

            <h2 id="sec-3">4. Chúng tôi chia sẻ thông tin với ai?</h2>
            <p>Chúng tôi có thể chia sẻ thông tin cá nhân và phi cá nhân với:</p>
            <ul>
              <li><strong>Chủ cơ sở sân bãi:</strong> Để xác nhận lịch đặt sân và cung cấp dịch vụ trực tiếp cho bạn.</li>
              <li><strong>Nhà cung cấp dịch vụ:</strong> Các đối tác quản lý máy chủ, gửi email, xử lý thanh toán, và đối tác vận chuyển.</li>
              <li><strong>Đối tác phân tích & quảng cáo:</strong> Các mạng quảng cáo, đơn vị phân tích website để cải thiện dịch vụ.</li>
              <li><strong>Cơ quan chức năng:</strong> Khi có yêu cầu hợp pháp từ cơ quan chính phủ nhằm bảo vệ quyền lợi, an toàn cộng đồng hoặc ngăn chặn vi phạm pháp luật.</li>
            </ul>

            <h2 id="sec-4">5. Mục đích sử dụng thông tin</h2>
            <p>Bất kỳ thông tin nào thu thập từ bạn sẽ được sử dụng vào các mục đích:</p>
            <ul>
              <li><strong>Xử lý giao dịch:</strong> Hoàn tất các đơn đặt sân, mua sắm sản phẩm và cung cấp mã truy cập IoT tại sân.</li>
              <li><strong>Cá nhân hóa trải nghiệm:</strong> Giúp hệ thống AI đề xuất sân bãi và đối thủ phù hợp nhất với trình độ của bạn.</li>
              <li><strong>Cải thiện dịch vụ:</strong> Nâng cấp tính năng website/ứng dụng dựa trên phản hồi thực tế.</li>
              <li><strong>Chăm sóc khách hàng:</strong> Hỗ trợ, giải đáp thắc mắc và xử lý các yêu cầu đổi trả, hoàn tiền.</li>
              <li><strong>Thông tin liên lạc:</strong> Gửi email/thông báo định kỳ về trạng thái đơn hàng, lịch đặt sân hoặc các chương trình khuyến mãi.</li>
            </ul>

            <h2 id="sec-5">6. Thời gian lưu trữ & Bảo mật dữ liệu</h2>
            <ul>
              <li><strong>Thời gian lưu trữ:</strong> Chúng tôi chỉ giữ thông tin cho đến khi cần thiết để cung cấp dịch vụ và tuân thủ quy định pháp luật (tối đa 6 năm). Khi bạn yêu cầu hủy tài khoản, dữ liệu sẽ được xóa hoặc ẩn danh trong vòng 60 ngày.</li>
              <li><strong>Biện pháp bảo mật:</strong> Toàn bộ dữ liệu nhạy cảm được truyền qua giao thức SSL và mã hóa nhiều lớp. Chúng tôi tuyệt đối <strong>không lưu trữ</strong> thông tin thẻ tín dụng của bạn trên máy chủ.</li>
              <li><em>Lưu ý:</em> Không có hệ thống mạng nào đảm bảo an toàn 100%. Bằng việc sử dụng dịch vụ, bạn đồng ý với các rủi ro bảo mật hệ thống khách quan.</li>
            </ul>

            <h2 id="sec-6">7. Quyền lợi của bạn</h2>
            <p>ZoSan tôn trọng quyền kiểm soát dữ liệu của người dùng. Bạn hoàn toàn có quyền:</p>
            <ul>
              <li>Truy cập, xem lại và chỉnh sửa thông tin cá nhân trong mục Cài đặt tài khoản.</li>
              <li>Yêu cầu hạn chế hoặc xóa bỏ hoàn toàn dữ liệu cá nhân (thông qua việc vô hiệu hóa tài khoản).</li>
              <li><em>Lưu ý:</em> Chúng tôi có thể yêu cầu xác minh danh tính trước khi thực hiện các thay đổi lớn để đảm bảo an toàn cho tài khoản của bạn.</li>
            </ul>

            <h2 id="sec-7">8. Cookies & Công nghệ theo dõi</h2>
            <ul>
              <li>ZoSan sử dụng Cookies và Local Storage để ghi nhớ trạng thái đăng nhập, lưu trữ tạm thời các thao tác đặt sân đang dang dở.</li>
              <li>Bạn có thể chủ động tắt Cookies trong cài đặt trình duyệt, tuy nhiên điều này có thể làm hạn chế một số tính năng tự động.</li>
              <li>Chúng tôi sử dụng công cụ như Facebook Pixel để đo lường hiệu quả các chiến dịch cộng đồng. Dữ liệu này tuân thủ nghiêm ngặt chính sách bảo mật của các đối tác.</li>
            </ul>

            <h2 id="sec-8">9. Cam kết pháp lý & Xử lý sự cố</h2>
            <ul>
              <li>Chính sách Bảo mật này tuân theo pháp luật hiện hành của nước Cộng hòa Xã hội Chủ nghĩa Việt Nam.</li>
              <li>Trong trường hợp bất khả kháng xảy ra vi phạm dữ liệu, ZoSan cam kết đánh giá phạm vi, thông báo cho người dùng bị ảnh hưởng trong vòng 72 giờ, báo cáo cơ quan quản lý và khẩn trương thực hiện các biện pháp khắc phục.</li>
            </ul>
            <p><em>Chính sách này có thể được cập nhật để phù hợp với các tính năng mới của hệ sinh thái. Bất kỳ thay đổi nào cũng sẽ được thông báo công khai trên nền tảng trước khi chính thức áp dụng.</em></p>
          </>
        );

      case "doi-tra":
        return (
          <>
            <p>
              Với mong muốn mang lại trải nghiệm mua sắm và sử dụng dịch vụ tuyệt vời nhất, ZoSan áp dụng chính sách đổi trả vô cùng linh hoạt, dễ dàng và đặt quyền lợi của cộng đồng thể thao lên hàng đầu.
            </p>

            <h2 id="sec-0">1. Chính sách đổi trả 60 ngày (Sản phẩm thể thao)</h2>
            <p>
              Đối với các sản phẩm dụng cụ, quần áo thể thao mua tại ZoSan, trong vòng <strong>60 ngày</strong> kể từ khi nhận hàng, bạn được quyền đổi/trả với <strong>bất kỳ lý do gì</strong>, tối đa 3 lần/đơn cho đến khi ưng ý (bao gồm cả các sản phẩm đã qua giặt và sử dụng).
            </p>
            <ul>
              <li><strong>Sản phẩm ngoại lệ (Không áp dụng đổi trả):</strong> Hàng Outlet, hàng Săn Deal, hàng in theo yêu cầu, và sản phẩm đóng gói theo pack cố định.</li>
              <li><strong>Bộ sưu tập giới hạn & phụ kiện đặc thù:</strong> Chỉ hỗ trợ đổi trả khi sản phẩm chưa sử dụng, chưa giặt là, còn nguyên tem mác, bao bì; không bị rách, sờn, dơ bẩn hay ám mùi (nước hoa, khói thuốc...).</li>
              <li><strong>Đơn hàng từ sàn TMĐT:</strong> ZoSan sẽ ưu tiên áp dụng chính sách của sàn TMĐT trước. Nếu đơn hàng đã quá hạn xử lý trên sàn, bạn hoàn toàn có thể liên hệ trực tiếp với CSKH của ZoSan để tiếp tục được hỗ trợ!</li>
            </ul>

            <h2 id="sec-1">2. Chính sách hoàn/hủy lịch đặt sân</h2>
            <p>
              Hỗ trợ hoàn 100% tiền cọc hoặc miễn phí dời lịch nếu bạn thao tác hủy trên hệ thống trước ít nhất <strong>6 tiếng</strong> so với giờ bóng lăn đã đặt.
            </p>

            <h2 id="sec-2">3. Quy trình 3 bước đổi trả tận nhà</h2>
            <ul>
              <li><strong>Bước 1:</strong> Điền thông tin Yêu cầu Đổi/Trả hàng trên website hoặc gọi trực tiếp số Hotline <strong>0945 669 525</strong>.</li>
              <li><strong>Bước 2:</strong> Nhận cuộc gọi xác nhận từ đội ngũ CSKH ZoSan về tình trạng sản phẩm và thời gian điều phối giao nhận.</li>
              <li><strong>Bước 3:</strong> Ngay khi xác nhận, chúng tôi sẽ gửi đơn hàng mới đến tận nơi (hoặc đến lấy đơn hàng hoàn về). Bạn chỉ cần đóng gói và gửi hàng cần đổi/trả cho Shipper là hoàn tất.</li>
            </ul>

            <h2 id="sec-3">4. Thời gian và quy định hoàn tiền</h2>
            <p>
              Khi yêu cầu Trả hàng - Hoàn tiền của bạn được CSKH xác nhận hợp lệ, ZoSan sẽ thực hiện hoàn tiền theo quy trình:
            </p>
            <ul>
              <li><strong>Lịch hoàn tiền:</strong> Lệnh hoàn tiền được hệ thống thực hiện định kỳ vào <strong>Thứ 2 và Thứ 5 hàng tuần</strong>.</li>
              <li><strong>Thời gian nhận tiền:</strong> Bạn sẽ nhận được tiền trong khoảng 24 giờ làm việc (không tính Thứ 7 & Chủ Nhật) sau khi lệnh hoàn tiền được duyệt, tùy thuộc vào ngân hàng thụ hưởng.</li>
              <li><strong>Giá trị hoàn lại:</strong> Bằng đúng giá trị sản phẩm bạn đã mua, sau khi trừ đi 25.000 VNĐ phí vận chuyển (nếu có).</li>
              <li><em>Lưu ý:</em> ZoSan có quyền quyết định dừng việc hỗ trợ đổi trả/hoàn tiền nếu phát hiện khách hàng sử dụng chính sách để trục lợi (như việc cố tình đổi trả quá nhiều lần).</li>
            </ul>

            <h2 id="sec-4">5. ZoSan làm gì với hàng đổi trả?</h2>
            <ul>
              <li><strong>Áo thun, quần short thể thao:</strong> Được thu gom, giặt sạch và gửi tặng cho các chương trình từ thiện.</li>
              <li><strong>Bít tất, đồ lót thể thao (nếu có):</strong> Hủy bỏ 100% để đảm bảo tiêu chuẩn vệ sinh an toàn.</li>
            </ul>
          </>
        );

      case "gia":
        return (
          <>
            <p>
              Chính sách Giá này quy định các nguyên tắc, phương thức niêm yết, hiển thị và áp dụng giá bán đối với toàn bộ hàng hóa (sản phẩm thể thao) và dịch vụ (đặt sân) được giới thiệu, chào bán trên hệ sinh thái ZoSan nhằm bảo đảm tính minh bạch, chính xác và tuân thủ các quy định pháp luật hiện hành về thương mại điện tử.
            </p>

            <h2 id="sec-0">1. Nguyên tắc niêm yết và hiển thị giá</h2>
            <ul>
              <li><strong>Đơn vị tiền tệ:</strong> Toàn bộ giá hàng hóa và dịch vụ trên ZoSan được niêm yết và hiển thị bằng Đồng Việt Nam (VNĐ).</li>
              <li><strong>Giá đã bao gồm thuế:</strong> Giá bán niêm yết trên hệ thống là giá đã bao gồm thuế giá trị gia tăng (VAT) theo quy định pháp luật hiện hành.</li>
              <li><strong>Chi phí phát sinh riêng:</strong> Phí vận chuyển, phí thu hộ (COD) đối với đơn hàng sản phẩm, hoặc phụ phí giờ cao điểm đối với dịch vụ đặt sân (nếu có) không nằm trong giá niêm yết ban đầu. Các khoản chi phí này sẽ được hệ thống tính toán và hiển thị rõ ràng để bạn kiểm tra trước khi xác nhận thanh toán.</li>
              <li><strong>Nguyên tắc suy đoán:</strong> Trường hợp thông tin giá trên hệ thống không thể hiện rõ đã bao gồm hay chưa bao gồm các chi phí liên quan, giá đó được mặc định hiểu là đã bao gồm toàn bộ các chi phí.</li>
            </ul>

            <h2 id="sec-1">2. Thời điểm giá có hiệu lực</h2>
            <p>
              Giá áp dụng cho một giao dịch là mức giá được hiển thị công khai trên ứng dụng/website tại thời điểm bạn hoàn tất thao tác đặt hàng/đặt sân và nhận được thông báo xác nhận thành công từ hệ thống. Mọi thay đổi về giá sau thời điểm đó sẽ không làm ảnh hưởng đến giao dịch đã được xác nhận.
            </p>
            <p>
              ZoSan có quyền điều chỉnh biểu giá căn cứ vào biến động chi phí, chương trình kinh doanh và yếu tố thị trường. Mọi sự thay đổi đều sẽ được cập nhật công khai trên nền tảng trước khi áp dụng cho các giao dịch mới.
            </p>

            <h2 id="sec-2">3. Chính sách khuyến mại, giảm giá</h2>
            <p>
              Các chương trình khuyến mại, mã giảm giá (voucher) được ZoSan công bố rộng rãi trên hệ thống, nêu rõ thời gian, điều kiện áp dụng và phạm vi (áp dụng cho mua đồ hay đặt sân). Giá sau khi áp dụng mã khuyến mại là mức giá cuối cùng bạn phải thanh toán (chưa bao gồm các khoản phí phát sinh quy định tại Mục 1).
            </p>

            <h2 id="sec-3">4. Xử lý trường hợp sai lệch thông tin giá</h2>
            <p>Trong trường hợp phát sinh lỗi kỹ thuật hệ thống IoT/Website, lỗi nhập liệu hoặc sự cố bất khả kháng dẫn đến giá hiển thị không chính xác so với biểu giá niêm yết thực tế, ZoSan có quyền:</p>
            <ul>
              <li>Chủ động liên hệ với bạn để thông báo về sự sai lệch và thống nhất phương án xử lý (điều chỉnh lại giá đúng, hoàn trả phần tiền chênh lệch hoặc hỗ trợ hủy giao dịch).</li>
              <li>Từ chối xác nhận hoặc hủy các đơn hàng/lịch đặt sân bị ảnh hưởng trực tiếp bởi lỗi hệ thống này, đồng thời hoàn trả 100% số tiền bạn đã thanh toán trong thời gian sớm nhất.</li>
            </ul>

            <h2 id="sec-4">5. Quyền và trách nhiệm của các bên</h2>
            <ul>
              <li><strong>Trách nhiệm của ZoSan:</strong> Công bố thông tin giá đầy đủ, chính xác, dễ tiếp cận; đảm bảo hệ thống luôn hiển thị tổng giá trị cuối cùng để bạn rà soát trước khi chốt giao dịch; tuyệt đối không thực hiện các hành vi găm hàng, tăng giá bất hợp lý hay niêm yết giá gây nhầm lẫn.</li>
              <li><strong>Quyền của bạn:</strong> Được cung cấp minh bạch mọi thông tin về giá cả, phụ phí trước khi quyết định; có quyền từ chối giao kết nếu không đồng ý với biểu giá; được quyền phản ánh, khiếu nại lên bộ phận CSKH nếu phát hiện bất kỳ sự sai lệch nào.</li>
            </ul>
          </>
        );

      case "Size":
        return (
          <>
            <p>
              Để mang lại trải nghiệm vừa vặn và thoải mái nhất khi vận động, ZoSan cung cấp bảng thông số kích cỡ chi tiết cho các dòng sản phẩm Nam và Nữ. Hãy tham khảo hướng dẫn dưới đây để chọn cho mình những trang phục và đôi giày ưng ý nhất!
            </p>

            {/* Mục 1: Áo thể thao nam */}
            <h2 id="sec-0">1. Bảng size áo thể thao nam</h2>
            <p style={{ fontSize: "14px", color: "#666", fontStyle: "italic" }}>
              *Áp dụng cho áo thun, áo polo, áo tanktop. Thông số có thể chênh lệch 1-2cm do độ co giãn của vải.
            </p>
            <div className="size-table-container">
              <table className="size-table">
                <thead>
                  <tr>
                    <th>Kích thước</th>
                    <th>S</th>
                    <th>M</th>
                    <th>L</th>
                    <th>XL</th>
                    <th>2XL</th>
                    <th>3XL</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td>Chiều cao (cm)</td><td>155 - 160</td><td>160 - 165</td><td>165 - 172</td><td>172 - 177</td><td>177 - 183</td><td>183 - 189</td></tr>
                  <tr><td>Cân nặng (kg)</td><td>48 - 55</td><td>55 - 62</td><td>62 - 69</td><td>69 - 76</td><td>76 - 85</td><td>85 - 90</td></tr>
                  <tr><td>Dài áo (cm)</td><td>65</td><td>67</td><td>69</td><td>71</td><td>73</td><td>75</td></tr>
                  <tr><td>Vòng ngực (cm)</td><td>94</td><td>98</td><td>102</td><td>106</td><td>110</td><td>114</td></tr>
                </tbody>
              </table>
            </div>
            
            <div style={{ backgroundColor: "#f1f3f5", padding: "16px 20px", borderRadius: "8px", margin: "20px 0" }}>
              <p style={{ margin: "0 0 10px 0", color: "#111" }}><strong>Mẹo nhỏ khi chọn size áo:</strong></p>
              <ul style={{ margin: 0, paddingLeft: "20px", color: "#333", lineHeight: "1.6" }}>
                <li>Luôn ưu tiên chọn theo <strong>chiều cao</strong> trước để tránh áo bị cộc.</li>
                <li>Ví dụ: Bạn cao 1m70 (Size L) nhưng chỉ nặng 58kg (Size M) ➔ Hãy chọn <strong>Size L</strong>.</li>
              </ul>
            </div>

            {/* Mục 2: Áo khoác nam */}
            <h2 id="sec-1" style={{ marginTop: "40px" }}>2. Bảng size áo khoác nam</h2>
            <div className="size-table-container">
              <table className="size-table">
                <thead>
                  <tr>
                    <th>Kích thước</th>
                    <th>M</th>
                    <th>L</th>
                    <th>XL</th>
                    <th>2XL</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td>Chiều cao (cm)</td><td>160 - 168</td><td>168 - 175</td><td>175 - 180</td><td>180 - 185</td></tr>
                  <tr><td>Cân nặng (kg)</td><td>55 - 64</td><td>65 - 72</td><td>73 - 79</td><td>80 - 88</td></tr>
                  <tr><td>Dài áo (cm)</td><td>68</td><td>70</td><td>72</td><td>74</td></tr>
                  <tr><td>Dài tay (cm)</td><td>61</td><td>62.5</td><td>64</td><td>65.5</td></tr>
                </tbody>
              </table>
            </div>

            {/* Mục 3: Giày nam */}
            <h2 id="sec-2" style={{ marginTop: "40px" }}>3. Bảng size giày nam</h2>
            <p style={{ fontSize: "14px", color: "#666", fontStyle: "italic" }}>
              *Đo từ gót chân đến ngón chân dài nhất. Nếu chân bạn bè ngang (dày), vui lòng cộng thêm 1 size.
            </p>
            <div className="size-table-container">
              <table className="size-table">
                <thead>
                  <tr>
                    <th>Size (EU)</th>
                    <th>39</th>
                    <th>40</th>
                    <th>41</th>
                    <th>42</th>
                    <th>43</th>
                    <th>44</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td>Chiều dài chân (cm)</td><td>24.5</td><td>25.0</td><td>26.0</td><td>26.5</td><td>27.5</td><td>28.0</td></tr>
                  <tr><td>Size US tương đương</td><td>6.5</td><td>7</td><td>8</td><td>8.5</td><td>9.5</td><td>10</td></tr>
                </tbody>
              </table>
            </div>

            {/* Mục 4: Sport Bra Nữ */}
            <h2 id="sec-3" style={{ marginTop: "40px" }}>4. Bảng size Sport Bra (Nữ)</h2>
            <div className="size-table-container">
              <table className="size-table">
                <thead>
                  <tr>
                    <th>Kích thước</th>
                    <th>XS</th>
                    <th>S</th>
                    <th>M</th>
                    <th>L</th>
                    <th>XL</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td>Cup</td><td>B</td><td>B</td><td>B</td><td>B</td><td>B</td></tr>
                  <tr><td>Vòng ngực (cm)</td><td>75 - 81</td><td>82 - 85</td><td>86 - 90</td><td>91 - 95</td><td>96 - 100</td></tr>
                  <tr><td>Chân ngực (cm)</td><td>65 - 68</td><td>69 - 73</td><td>74 - 78</td><td>79 - 83</td><td>84 - 87</td></tr>
                  <tr><td>Cân nặng (kg)</td><td>40 - 45</td><td>45 - 50</td><td>50 - 55</td><td>55 - 60</td><td>60 - 65</td></tr>
                </tbody>
              </table>
            </div>

            {/* Mục 5: Legging Nữ */}
            <h2 id="sec-4" style={{ marginTop: "40px" }}>5. Bảng size Legging (Nữ)</h2>
            <div className="size-table-container">
              <table className="size-table">
                <thead>
                  <tr>
                    <th>Kích thước</th>
                    <th>S</th>
                    <th>M</th>
                    <th>L</th>
                    <th>XL</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td>Cân nặng (kg)</td><td>42 - 48</td><td>49 - 54</td><td>55 - 60</td><td>61 - 66</td></tr>
                  <tr><td>Vòng eo (cm)</td><td>60 - 66</td><td>67 - 72</td><td>73 - 78</td><td>79 - 84</td></tr>
                  <tr><td>Vòng mông (cm)</td><td>80 - 86</td><td>87 - 92</td><td>93 - 98</td><td>99 - 104</td></tr>
                  <tr><td>Dài quần (cm)</td><td>84</td><td>86</td><td>88</td><td>90</td></tr>
                </tbody>
              </table>
            </div>

            {/* Mục 6: Giày nữ */}
            <h2 id="sec-5" style={{ marginTop: "40px" }}>6. Bảng size giày nữ</h2>
            <div className="size-table-container">
              <table className="size-table">
                <thead>
                  <tr>
                    <th>Size (EU)</th>
                    <th>35</th>
                    <th>36</th>
                    <th>37</th>
                    <th>38</th>
                    <th>39</th>
                    <th>40</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td>Chiều dài chân (cm)</td><td>22.0</td><td>22.5</td><td>23.5</td><td>24.0</td><td>24.5</td><td>25.0</td></tr>
                  <tr><td>Size US tương đương</td><td>5</td><td>5.5</td><td>6.5</td><td>7</td><td>8</td><td>8.5</td></tr>
                </tbody>
              </table>
            </div>
          </>
        );

      case "thanh-toan":
        return (
          <>
            <p>
              Chính sách này quy định các hình thức thanh toán được chấp nhận và quy trình xử lý hoàn tiền khi bạn thực hiện giao dịch (mua sắm sản phẩm hoặc đặt sân) trên nền tảng hệ sinh thái thể thao ZoSan, nhằm bảo đảm quyền lợi người tiêu dùng và tuân thủ chặt chẽ quy định pháp luật.
            </p>

            <h2 id="sec-0">1. Mục đích và phạm vi áp dụng</h2>
            <p>Chính sách áp dụng đối với tất cả khách hàng thực hiện giao dịch trên hệ thống ZoSan, cũng như toàn bộ đội ngũ vận hành, đối tác và bộ phận liên quan trong quá trình xử lý dòng tiền.</p>

            <h2 id="sec-1">2. Các hình thức thanh toán được chấp nhận</h2>
            <p>Nhằm mang lại trải nghiệm mượt mà, hệ thống ZoSan tích hợp đa dạng các cổng thanh toán điện tử an toàn. Bạn có thể lựa chọn một trong các hình thức sau:</p>
            <ul>
              <li><strong>Ví điện tử VNPAY & ZaloPay:</strong> Quét mã QR thanh toán nhanh chóng; hỗ trợ thẻ Visa, Napas, VietQR, Mastercard, JCB.</li>
              <li><strong>Ví MoMo & Apple Pay:</strong> Thanh toán tiện lợi qua ứng dụng ví điện tử được mã hóa.</li>
              <li><strong>Chuyển khoản ngân hàng:</strong> Quét mã QR tự động với thông tin đơn hàng được tạo sẵn.</li>
              <li><strong>Thanh toán khi nhận hàng (COD):</strong> Áp dụng riêng cho các đơn đặt mua dụng cụ/sản phẩm thể thao (không áp dụng cho dịch vụ đặt sân trả trước).</li>
            </ul>
            <p><em>*Lưu ý: Các cổng thanh toán, ví điện tử nêu trên do các tổ chức trung gian được Ngân hàng Nhà nước Việt Nam cấp phép. Hệ thống kiến trúc của ZoSan tích hợp trực tiếp qua API mã hóa bảo mật nhiều lớp và hoàn toàn <strong>không</strong> lưu trữ thông tin thẻ hay tài khoản ngân hàng của bạn trên máy chủ cục bộ.</em></p>

            <h2 id="sec-2">3. Chính sách hoàn tiền</h2>
            <ul>
              <li><strong>Điều kiện hoàn tiền:</strong> ZoSan tự động kích hoạt hoàn tiền khi yêu cầu Trả hàng của bạn được bộ phận CSKH xác nhận hợp lệ, hoặc khi bạn thực hiện hủy lịch đặt sân trên hệ thống đúng quy định (trước ít nhất 4 tiếng so với giờ bóng lăn).</li>
              <li><strong>Thời gian xử lý:</strong> Lệnh hoàn tiền được đối soát và thực hiện định kỳ vào <strong>Thứ 2 và Thứ 5 hằng tuần</strong>. Sau khi lệnh được duyệt, bạn sẽ nhận được tiền trong khoảng 24 giờ làm việc (không tính Thứ 7 & Chủ Nhật), tùy thuộc vào thời gian xử lý của ngân hàng thụ hưởng.</li>
              <li><strong>Số tiền hoàn lại:</strong> Đối với đơn đặt sân là hoàn 100% tiền cọc. Đối với đơn mua sản phẩm, số tiền hoàn là giá trị sản phẩm sau khi đã trừ 25.000 VNĐ phí vận chuyển (nếu có phát sinh), trừ trường hợp lỗi thuộc về khâu đóng gói/vận chuyển của ZoSan.</li>
              <li><strong>Quy định chống lạm dụng:</strong> Chúng tôi có quyền từ chối hỗ trợ hoàn tiền hoặc giới hạn tài khoản nếu phát hiện hành vi cố tình trục lợi chính sách (ví dụ: liên tục đặt rồi hủy sân số lượng lớn gây ảnh hưởng đến chủ sân, hoặc đổi trả sản phẩm bất thường).</li>
            </ul>

            <h2 id="sec-3">4. Thông tin liên hệ hỗ trợ</h2>
            <p>Nếu có bất kỳ thắc mắc hay sự cố nào phát sinh trong quá trình giao dịch, đội ngũ hỗ trợ của chúng tôi luôn sẵn sàng đồng hành cùng bạn:</p>
            <ul>
              <li><strong>Hotline:</strong> 0945 669 525</li>
              <li><strong>Email:</strong> ZoSan@gmail.com</li>
            </ul>
          </>
        );

      case "giao-hang":
        return (
          <>
            <p>
              Giao hàng nhanh chóng và đúng hẹn cho 95% đơn hàng là mục tiêu mà đội ngũ vận hành của ZoSan luôn hướng tới. Với mạng lưới đối tác vận chuyển uy tín như SPX và Giao Hàng Nhanh (GHN), bạn hãy tin ở ZoSan, chúng tôi cam kết sẽ làm được!
            </p>

            <h2 id="sec-0">1. Hệ thống trung tâm vận hành</h2>
            <p>
              Để tối ưu hóa thời gian giao nhận trên toàn quốc, hệ thống xử lý đơn hàng của ZoSan được điều phối linh hoạt:
            </p>
            <ul>
              <li><strong>Khu vực phía Nam & Miền Tây:</strong> Các đơn hàng sẽ được đóng gói và xuất phát trực tiếp từ trung tâm vận hành chính của ZoSan tại Cà Mau và kho vệ tinh tại TP. Hồ Chí Minh.</li>
              <li><strong>Các khu vực còn lại (Miền Trung & Miền Bắc):</strong> Đơn hàng sẽ được điều phối tự động qua mạng lưới trung tâm khai thác của các đối tác vận chuyển lớn để đến tay bạn một cách an toàn nhất.</li>
            </ul>

            <h2 id="sec-1">2. Thời gian vận chuyển trung bình</h2>
            <ul>
              <li><strong>Nội thành TP. Hồ Chí Minh & Cà Mau:</strong> Nhận hàng thần tốc trong vòng <strong>1 - 2 ngày</strong> kể từ khi đơn hàng được xác nhận. Thông thường có thể sớm hơn tùy thuộc vào khung giờ bạn đặt (không tính Chủ Nhật và ngày Lễ). Nếu đơn hàng thuộc dạng đặt trước hoặc cần chuyển kho, CSKH của ZoSan sẽ gọi điện thông báo ngay cho bạn.</li>
              <li><strong>Các tỉnh thành khác:</strong> Thời gian giao hàng dao động từ <strong>2 - 5 ngày</strong> (thường là 2-4 ngày). Nếu sau 3 ngày kể từ khi đặt hàng mà bạn chưa nhận được cuộc gọi từ bưu tá, vui lòng liên hệ ngay với ZoSan để được hỗ trợ tra cứu.</li>
            </ul>

            <h2 id="sec-2">3. Hỗ trợ giao hàng hỏa tốc</h2>
            <p>
              Chúng tôi hiểu rằng đôi khi bạn sẽ cần dụng cụ thể thao gấp cho một trận đấu sắp diễn ra. Trong những trường hợp khẩn cấp, hãy liên hệ ngay Hotline <strong>0945 669 525</strong>. 
            </p>
            <p>
              ZoSan không dám cam kết có thể hỗ trợ giao ngay lập tức 100% (do rào cản địa lý), nhưng đội ngũ của chúng tôi <strong>chắc chắn sẽ làm mọi cách có thể</strong> để giúp bạn nhận được đồ kịp thời và không bị lỡ nhịp đam mê!
            </p>
          </>
        );

      case "CSKH":
        return (
          <>
            <p>
              Thương mại điện tử và dịch vụ đặt sân trực tuyến mang lại nhiều tiện lợi, nhưng đôi khi cũng đi kèm không ít rắc rối: sản phẩm không giống mô tả, quy trình đổi trả phiền toái, hay khi ra sân lại gặp sự cố lỗi lịch. ZoSan tin rằng những rào cản này hoàn toàn có thể bị phá vỡ nếu nền tảng thực sự làm tốt vai trò của mình.
            </p>
            <p>
              Tại ZoSan, bạn sẽ trải nghiệm những chính sách và dịch vụ mà <strong>RẤT ÍT KHI TÌM THẤY</strong> ở những nơi khác. Tất cả những điều chúng tôi đang theo đuổi chỉ nhằm một mục đích duy nhất: <strong>Đảm bảo 100% khách hàng hài lòng!</strong>
            </p>

            <h2 id="sec-0">1. Liên hệ dễ dàng & Phục vụ 16h/ngày</h2>
            <ul>
              <li><strong>Kênh liên hệ đa dạng:</strong> Hotline 0945 669 525 được đặt ở mọi nơi (Website, App, Bao bì...). Đội ngũ CSKH cam kết 100% cuộc gọi sẽ được bắt máy; nếu lỡ gọi nhỡ do hệ thống quá tải, chúng tôi sẽ gọi lại cho bạn ngay lập tức.</li>
              <li><strong>Thời gian hoạt động xuyên suốt:</strong> Từ 6:00 sáng đến 22:00 tối tất cả các ngày trong tuần (bao gồm cả Lễ/Tết). Bất kể bạn chơi thể thao ca sáng sớm hay tối muộn, chúng tôi luôn ở đây để hỗ trợ.</li>
              <li><strong>Không giới hạn thời gian:</strong> Chúng tôi không ép nhân viên phải kết thúc cuộc gọi thật nhanh. ZoSan khuyến khích CSKH tâm sự và trao đổi nhiều hơn để thực sự hiểu nhu cầu thể thao của bạn.</li>
            </ul>

            <h2 id="sec-1">2. Văn hóa "Say YES" & Tương tác cá nhân hóa</h2>
            <ul>
              <li><strong>Nói không với kịch bản (No Scripts):</strong> Ở ZoSan, mọi thứ đều không có kịch bản rập khuôn. Đội ngũ của chúng tôi được đào tạo để trò chuyện và xử lý linh hoạt theo từng tình huống cụ thể của mỗi khách hàng.</li>
              <li><strong>Văn hóa Say YES:</strong> Đội ngũ CSKH được trao quyền hành tối đa để có thể giải quyết các yêu cầu đổi trả, hủy lịch sân hoặc bù đắp thiệt hại một cách <strong>NHANH - ĐẦY ĐỦ - ĐÁNG NHỚ</strong> ngay trong cuộc gọi.</li>
            </ul>

            <h2 id="sec-2">3. Trải nghiệm dịch vụ "Không ma sát"</h2>
            <ul>
              <li><strong>Đổi trả tận cửa (Door-to-door):</strong> Bạn mua áo thể thao nhưng không vừa? Không cần ra bưu điện! Bưu tá của ZoSan sẽ mang sản phẩm mới đến tận nhà và thu hồi sản phẩm cũ đi trong cùng 1 lần giao nhận hoàn toàn miễn phí.</li>
              <li><strong>Hoàn tiền thần tốc:</strong> Nếu bạn không hài lòng và muốn trả hàng, toàn bộ quá trình được miễn phí và tiền sẽ hoàn về tài khoản của bạn chỉ trong khoảng 24h làm việc.</li>
              <li><strong>Đóng gói như một món quà:</strong> Dù chỉ mua một phụ kiện nhỏ, mỗi đơn hàng của ZoSan đều được đóng gói cẩn thận 2 lớp, đảm bảo sự trọn vẹn và cảm giác hào hứng khi bạn mở hộp.</li>
            </ul>
          </>
        );

      default:
        return <p>Nội dung đang được cập nhật...</p>;
    }
  };

  // Khối Mục lục động (TOC)
  const renderToc = () => {
    let tocItems = [];
    if (activeTab === "gioi-thieu") {
      tocItems = [
        "1. Câu chuyện và Sứ mệnh", 
        "2. Hệ sinh thái ZoSan có gì đặc biệt?", 
        "3. Lời cam kết từ đội ngũ"
      ];
    } else if (activeTab === "lien-he") {
      tocItems = [
        "1. Thông tin liên hệ chung", 
        "2. Dành cho Đối tác & Chủ sân bãi", 
        "3. Trở thành Đại sứ Cộng đồng"
      ];
    }else if (activeTab === "bao-mat") {
      tocItems = [
        "1. Định nghĩa và thuật ngữ chính",
        "2. Chúng tôi thu thập thông tin gì?",
        "3. Nguồn thu thập thông tin từ Bên thứ ba",
        "4. Chúng tôi chia sẻ thông tin với ai?",
        "5. Mục đích sử dụng thông tin",
        "6. Thời gian lưu trữ & Bảo mật dữ liệu",
        "7. Quyền lợi của bạn",
        "8. Cookies & Công nghệ theo dõi",
        "9. Cam kết pháp lý & Xử lý sự cố"
      ];
    } else if (activeTab === "doi-tra") {
      tocItems = [
        "1. Chính sách đổi trả 60 ngày (Sản phẩm thể thao)",
        "2. Chính sách hoàn/hủy lịch đặt sân",
        "3. Quy trình 3 bước đổi trả tận nhà",
        "4. Thời gian và quy định hoàn tiền",
        "5. ZoSan làm gì với hàng đổi trả?"
      ];
    } else if (activeTab === "gia") {
      tocItems = [
        "1. Nguyên tắc niêm yết và hiển thị giá", 
        "2. Thời điểm giá có hiệu lực", 
        "3. Chính sách khuyến mại, giảm giá",
        "4. Xử lý trường hợp sai lệch thông tin giá",
        "5. Quyền và trách nhiệm của các bên"
      ];
    } else if (activeTab === "Size") { 
      tocItems = [
        "1. Bảng size áo thể thao nam",
        "2. Bảng size áo khoác nam",
        "3. Bảng size giày nam",
        "4. Bảng size Sport Bra (Nữ)",
        "5. Bảng size Legging (Nữ)",
        "6. Bảng size giày nữ"
      ];
    } else if (activeTab === "thanh-toan") {
      tocItems = [
        "1. Mục đích và phạm vi áp dụng",
        "2. Các hình thức thanh toán được chấp nhận",
        "3. Chính sách hoàn tiền",
        "4. Thông tin liên hệ hỗ trợ"
      ];
    } else if (activeTab === "giao-hang") {
      tocItems = [
        "1. Hệ thống trung tâm vận hành",
        "2. Thời gian vận chuyển trung bình",
        "3. Hỗ trợ giao hàng hỏa tốc"
      ];
    } else if (activeTab === "CSKH") {
      tocItems = [
        "1. Liên hệ dễ dàng & Phục vụ 16h/ngày",
        "2. Văn hóa \"Say YES\" & Tương tác cá nhân hóa",
        "3. Trải nghiệm dịch vụ \"Không ma sát\""
      ];
    }

    if (tocItems.length === 0) return null;

    return (
      <div className="toc-box">
        <div className="toc-header" onClick={() => setIsTocOpen(!isTocOpen)}>
          <span>Mục lục</span>
          <span className="toc-toggle">{isTocOpen ? "▲" : "▼"}</span>
        </div>
        {isTocOpen && (
          <div className="toc-body">
            <ul className="toc-list">
              {tocItems.map((item, index) => (
                <li key={index}>
                  <a href={`#sec-${index}`} className="toc-link" onClick={(e) => scrollToSection(e, `sec-${index}`)}>
                    {item}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <Header />
      <main className="about-page-wrapper">
        <div className="about-container">
          
          {/* SIDEBAR NAVIGATION */}
          <aside className="about-sidebar">
            <nav className="sticky-nav">
              <ul className="nav-links">
                {TABS.map((tab) => (
                  <li key={tab.id}>
                    <button
                      className={activeTab === tab.id ? "active" : ""}
                      onClick={() => setActiveTab(tab.id)}
                    >
                      {tab.label}
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>

          {/* MAIN CONTENT */}
          <article className="about-content">
            <h1 className="page-title">{TABS.find((t) => t.id === activeTab)?.label}</h1>
            <p className="last-updated">Cập nhật lần cuối: 27/07/2026</p>

            {renderToc()}

            <div className="about-body-text">
              {renderContent()}
            </div>
          </article>
        </div>
      </main>
      <Footer />
    </>
  );
}