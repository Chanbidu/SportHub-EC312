<?php

declare(strict_types=1);

/**
 * ZoSan Community Seed — 4 Danh mục & 6 Bài viết Review / Chia sẻ Kinh nghiệm Chuyên sâu
 * Giọng văn tự nhiên, thực tế từ góc nhìn người chơi thể thao phong trào & bán chuyên.
 */

require_once __DIR__ . '/config.php';

$db = new Database();
$pdo = $db->getConnection();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

// Lấy 1 user hợp lệ làm tác giả (ưu tiên admin hoặc user đầu tiên)
$authorId = (int)$pdo->query("SELECT user_id FROM users ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, user_id ASC LIMIT 1")->fetchColumn();
if ($authorId <= 0) {
    fwrite(STDERR, "Không tìm thấy user nào trong bảng users.\n");
    exit(1);
}

// Helper lấy ảnh thật theo category_slug hoặc product_slug
function pickImage(PDO $pdo, string $slugHint, string $catFallback): string
{
    $stmt = $pdo->prepare("
        SELECT pi.image_url
        FROM products p
        JOIN product_images pi ON pi.product_id = p.product_id AND pi.is_primary = 1
        WHERE p.product_slug = ?
        LIMIT 1
    ");
    $stmt->execute([$slugHint]);
    $url = $stmt->fetchColumn();
    if ($url) return (string)$url;

    $stmt2 = $pdo->prepare("
        SELECT pi.image_url
        FROM products p
        JOIN categories c ON c.category_id = p.category_id
        JOIN product_images pi ON pi.product_id = p.product_id AND pi.is_primary = 1
        WHERE c.category_slug = ? AND p.status = 'active'
        ORDER BY p.product_id DESC
        LIMIT 1
    ");
    $stmt2->execute([$catFallback]);
    return (string)($stmt2->fetchColumn() ?: '/uploads/products/li-ning-axforce-100/1.jpg');
}

// 1. Seed 4 danh mục chuẩn
$cats = [
    ['Cầu lông', 'cau-long', 'Kinh nghiệm đánh cầu, chọn vợt, căng cước và bảo vệ cổ tay cho anh em sân cầu.'],
    ['Bóng bàn', 'bong-ban', 'Chia sẻ thực tế về cốt vợt, mặt vợt, kỹ thuật giật bóng và dán mặt vợt chuẩn.'],
    ['Pickleball', 'pickleball', 'Góc chơi Pickleball từ cơ bản đến thi đấu phong trào, review vợt Carbon và chiến thuật dink.'],
    ['Review & Chọn đồ', 'review-dung-cu', 'Đánh giá chân thực sau thời gian dài sử dụng giày, vợt, phụ kiện thể thao tại SportHub.'],
];

$stmtCat = $pdo->prepare("
    INSERT INTO post_categories (name, slug, description)
    VALUES (?, ?, ?)
    ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description)
");
foreach ($cats as $c) {
    $stmtCat->execute($c);
}

$catMap = [];
foreach ($pdo->query("SELECT id, slug FROM post_categories") as $row) {
    $catMap[$row['slug']] = (int)$row['id'];
}

// 2. 6 bài viết chuyên sâu, giàu trải nghiệm thực tế
$posts = [
    [
        'cat'   => 'cau-long',
        'slug'  => 'sai-lam-mua-vot-cau-long-cung-nang-dau-dau-co-tay',
        'title' => 'Đừng vội mua vợt đắt tiền nhất sân: Chuyện mình tốn hơn 4 triệu rồi vẫn phải quay lại cây 4U thân dẻo',
        'cover' => pickImage($pdo, 'li-ning-axforce-100', 'vot-cau-long'),
        'excerpt' => 'Hồi mới lên đánh cầu phong trào được nửa năm, thấy mấy anh đánh đôi đập nổ sân bằng vợt đầu nặng thân cứng nên mình cũng cố bấm bụng mua theo. Kết quả sau 3 buổi là ê ẩm nguyên cánh tay phải.',
        'days_ago' => 1,
        'content' => <<<HTML
<p>Hồi mới đi đánh cầu đều tuần 3 buổi ở cụm sân Thủ Đức, mình cũng dính đúng cái bẫy tâm lý mà gần như 80% người mới chơi đều gặp: nhìn mấy anh đánh lâu năm cầm cây vợt đầu nặng, căng 11.5–12kg đập cầu nghe "bốp" đã tai quá nên nghĩ cứ mua cây xịn nhất là tự nhiên đánh hay lên.</p>

<p>Thực tế phũ phàng hơn nhiều. Ba buổi đầu cầm cây thân quá cứng, cầu bay còn ngắn hơn cả lúc cầm cây vợt cũ giá hơn một triệu. Hôm thứ tư đánh xong hai séc đôi, sáng hôm sau cầm ly cà phê còn thấy nhói nhẹ ở khớp cổ tay. Lúc mang vợt ra nhờ kỹ thuật viên kiểm tra lại mới vỡ lẽ: lực cổ tay mình chưa đủ bẻ thân vợt để tạo độ đàn hồi, thành ra toàn bộ phản lực khi chạm cầu dội ngược hết vào khớp.</p>

<h3>Ba mốc chọn vợt mình rút ra sau gần 2 năm đóng học phí</h3>
<ul>
  <li><strong>Đừng chạy theo số ký căng cước:</strong> Nếu bạn mới chơi dưới 1 năm hoặc đánh giải trí sau giờ làm, mức <strong>10kg đến 10.5kg</strong> là cực kỳ dễ chịu. Căng quá cao khi cổ tay chưa khỏe chỉ làm cầu lì, tốn sức và dễ rách cơ cẳng tay.</li>
  <li><strong>Chọn trọng lượng 4U (khoảng 82–84g) là an toàn nhất cho đánh đôi:</strong> Nhịp đánh đôi ở Việt Nam rất nhanh, nhiều pha chụp lưới và thủ cầu sát người. Vợt 3U tuy đập nặng nhưng xoay trở chậm hơn rõ rệt ở cuối buổi khi tay đã mỏi.</li>
  <li><strong>Thân trung bình hoặc hơi dẻo giúp bạn giữ sức cả buổi 2 tiếng:</strong> Khi phòng thủ bị ép trái tay, một cây vợt có độ trợ lực tốt sẽ đẩy cầu sâu cuối sân dễ dàng hơn nhiều.</li>
</ul>

<p>Hiện tại mình đang luân phiên đánh hai cây: hôm nào sung sức đánh đơn hoặc đứng sau đập cầu thì cầm <a href="/products/li-ning-axforce-100"><strong>Li-Ning Axforce 100</strong></a> (đan 10.5kg), còn hôm nào đánh đôi giao lưu liên tục 2 tiếng thì chuyển sang dòng cân bằng công thủ nhẹ nhàng hơn. Anh em nào đang phân vân chưa biết tay mình hợp thông số nào cứ thử bấm mục <em>Trợ lý chọn vợt 30s</em> trên web hoặc ghé cụm sân cầm thử trực tiếp trước khi xuống tiền, đỡ tốn tiền oan lắm.</p>
HTML,
    ],
    [
        'cat'   => 'review-dung-cu',
        'slug'  => 'suyt-lat-co-chan-vi-mang-giay-chay-bo-di-danh-cau-long',
        'title' => 'Suýt lật cổ chân ở séc thứ 3: Tại sao tuyệt đối đừng mang giày chạy bộ vào sân cầu lông hay Pickleball?',
        'cover' => pickImage($pdo, 'yonex-power-cushion-65-z3', 'giay-cau-long'),
        'excerpt' => 'Nhiều bạn mới đi sân hay tận dụng luôn đôi giày chạy bộ ở nhà vì thấy êm. Mình cũng từng nghĩ vậy cho tới khi trượt một pha cứu cầu sát biên ngang và phải nghỉ sân gần 3 tuần.',
        'days_ago' => 2,
        'content' => <<<HTML
<p>Chắc chắn ai mới rủ nhau đi đánh cầu lông hay Pickleball cũng từng nghe câu: <em>"Mang tạm đôi giày chạy bộ đi, êm chân lắm!"</em>. Mình trước đây cũng tiết kiệm kiểu đó vì nghĩ giày thể thao nào mà chẳng giống nhau.</p>

<p>Nhưng cấu trúc của hai loại giày này sinh ra cho hai chuyển động hoàn toàn trái ngược. Giày chạy bộ có phần đế dày, mềm và hơi vát cong để đẩy cơ thể lao thẳng về phía trước. Còn khi bạn bước vào sân cầu lông hay sân Pickleball, hơn 70% bước chân là <strong>đạp ngang, phanh gấp và chuyển hướng đột ngột</strong>. Đế giày chạy càng cao và càng mềm thì khi phanh ngang, cổ chân bạn càng dễ bị nghiêng và lật ra ngoài.</p>

<h3>Cảm giác khác biệt ngay buổi đầu chuyển sang giày sân chuyên dụng</h3>
<p>Sau cú trượt hú vía hồi tháng trước, mình quyết định đầu tư hẳn một đôi chuyên sân là <a href="/products/yonex-power-cushion-65-z3"><strong>Yonex Power Cushion 65 Z3</strong></a>. Ba điểm mình thấy đáng tiền nhất sau gần 20 buổi đánh thực tế:</p>
<ul>
  <li><strong>Đế cao su non (non-marking) bám thảm cực chắc:</strong> Tiếng rít đặc trưng mỗi lần đạp bước xuất phát nghe rất tự tin, không còn cảm giác bị trượt nhẹ trên thảm PVC có mồ hôi.</li>
  <li><strong>Trọng tâm thấp và khung chống xoắn giữa đế:</strong> Những pha lao lên bỏ nhỏ sát lưới rồi bật lùi về phông cầu cảm giác bàn chân được giữ cố định, không bị xô mũi chân vào thành giày.</li>
  <li><strong>Giảm đau gót và đầu gối thấy rõ:</strong> Hôm nào đánh 2 tiếng liên tục về nhà không còn bị mỏi thốn gan bàn chân như hồi đi giày thường.</li>
</ul>

<p>Một mẹo nhỏ cho mấy bạn chân bè ngang kiểu người Việt mình: khi chọn size trên SportHub, nhớ dùng <strong>Máy tính quy đổi Size giày</strong> ngay trong trang sản phẩm rồi chọn chế độ <em>Chân bè ngang (Wide)</em>. Cộng thêm 0.5 cm so với chiều dài bàn chân thực tế khi mang tất dày sẽ vừa khít, không bị bầm móng ngón cái sau mấy trận căng.</p>
HTML,
    ],
    [
        'cat'   => 'bong-ban',
        'slug'  => 'combo-cot-vot-viscaria-mat-tenergy-05-hurricane-3-thuc-te',
        'title' => 'Trên tay 1 tháng bộ combo quốc dân bóng bàn: Cốt Butterfly Viscaria ALC dán Tenergy 05 & Hurricane 3 Neo',
        'cover' => pickImage($pdo, 'cot-vot-bong-ban-butterfly-viscaria-alc', 'cot-vot-bong-ban'),
        'excerpt' => 'Không phải ngẫu nhiên mà dân chơi bóng bàn từ phong trào nâng cao tới giải tỉnh đều ít nhất một lần thử qua Viscaria ALC. Đây là cảm nhận thật của mình sau 1 tháng đánh giao lưu đều đặn.',
        'days_ago' => 4,
        'content' => <<<HTML
<p>Chơi bóng bàn được 3 năm, đổi qua cũng phải 4–5 cây cốt thuần gỗ rồi cốt Carbon đời cũ, cuối cùng mình vẫn quay về bộ combo mà anh em trong CLB hay gọi vui là "chân ái khó bỏ": cốt <a href="/products/cot-vot-bong-ban-butterfly-viscaria-alc"><strong>Butterfly Viscaria ALC</strong></a>, bên thuận tay dán <a href="/products/mat-vot-bong-ban-dhs-hurricane-3-neo"><strong>DHS Hurricane 3 Neo</strong></a>, còn bên trái tay dán <a href="/products/mat-vot-bong-ban-butterfly-tenergy-05"><strong>Butterfly Tenergy 05</strong></a>.</p>

<h3>Tại sao sự kết hợp này lại dễ đánh đến vậy?</h3>
<p>Cái hay nhất của cấu trúc gỗ kết hợp sợi Arylate-Carbon (ALC) trên Viscaria là nó <strong>không bị "tưng" mất kiểm soát</strong> như mấy dòng Carbon thuần tốc độ. Khi bạn đỡ giao bóng ngắn trên bàn hoặc gò bóng nặng, mặt vợt vẫn giữ bóng đủ lâu để bạn cảm nhận rõ độ xoáy.</p>

<ul>
  <li><strong>Bên phải (DHS Hurricane 3 Neo):</strong> Lớp mặt Tàu hơi bám dính giúp những cú giao bóng ngắn cực xoáy và gài bóng sát lưới rất khó chịu. Khi vào lực giật xung, bóng đi vòng cung thấp và cắm sâu cuối bàn, đối thủ chặn lại rất dễ rúc lưới.</li>
  <li><strong>Bên trái (Butterfly Tenergy 05):</strong> Bù lại hoàn hảo cho sự tốn lực của mặt Tàu. Trái tay chỉ cần vẩy nhẹ cổ tay hoặc bạt phản công là bóng đi rất nhanh và có độ vồng an toàn qua lưới.</li>
</ul>

<p>Điểm mình khá ưng khi đặt bộ này trên SportHub là lúc chọn mua cốt và mặt, mình tick luôn mục <strong>Dán sẵn 2 mặt vợt bằng keo sữa + dán viền bảo vệ (0đ)</strong> rồi chọn nhận hàng tại cụm sân sau 2 tiếng. Tới lấy vợt thấy kỹ thuật viên cắt viền sắc lẹm, không bị nham nhở bọt khí — cầm ra bàn đánh test được luôn, rất tiện cho anh em ngại tự quét keo ở nhà.</p>
HTML,
    ],
    [
        'cat'   => 'pickleball',
        'slug'  => 'chon-vot-pickleball-16mm-hay-14mm-cho-nguoi-moi-chuyen-tu-cau-long',
        'title' => 'Từ cầu lông nhảy sang Pickleball: Nên chọn vợt lõi 16mm hay 14mm để đỡ đánh bóng bay ra ngoài?',
        'cover' => pickImage($pdo, 'vot-pickleball-joola-perseus-pro-16mm', 'pickleball'),
        'excerpt' => 'Mấy buổi đầu chuyển từ cầu lông sang Pickleball, bệnh chung của tụi mình là vẩy cổ tay quá mạnh khiến bóng bay vọt qua vạch cuối sân. Chọn đúng độ dày lõi vợt sẽ giúp bạn sửa lỗi này nhanh gấp đôi.',
        'days_ago' => 5,
        'content' => <<<HTML
<p>Nửa năm nay phong trào Pickleball bùng nổ thật sự, nguyên nhóm cầu lông tối thứ 3–5 của mình cũng rủ nhau đặt sân đánh thử cho đổi gió. Khổ nỗi mấy ông đánh cầu lông quen dùng cổ tay vẩy nhanh, bước sang sân Pickleball cầm mấy cây vợt mỏng đánh bóng cứ bay thẳng ra ngoài biên cuối sân.</p>

<p>Sau khi mượn thử gần chục cây vợt từ 13mm, 14mm đến 16mm của anh em trên sân, mình rút ra một nguyên tắc cực kỳ dễ nhớ cho người mới:</p>

<h3>Lõi 16mm (Kiểm soát) vs Lõi 14mm (Tấn công nhanh)</h3>
<ul>
  <li><strong>Lõi dày 16mm:</strong> Hấp thụ lực bóng tốt hơn, giúp những cú <em>dink</em> nhẹ sát lưới và pha <em>reset</em> bóng trước cú đập mạnh của đối thủ êm hơn hẳn. Vùng điểm ngọt (sweet spot) rộng nên đánh lệch tâm vẫn ít bị rung tay. Nếu bạn mới chuyển từ cầu lông sang và hay bị dư lực, cứ mạnh dạn chọn bản 16mm như <a href="/products/vot-pickleball-joola-perseus-pro-16mm"><strong>Joola Ben Johns Perseus Pro 16mm</strong></a> hoặc <a href="/products/vot-pickleball-selkirk-vanguard-control"><strong>Selkirk Vanguard Control</strong></a>.</li>
  <li><strong>Lõi mỏng 14mm:</strong> Bóng rời mặt vợt nhanh hơn (pop mạnh hơn), rất sướng khi đứng trên lưới đôi công nhanh (hands battle). Tuy nhiên bạn cần kiểm soát lực tay tốt hơn một chút để bóng không bị bật cao cho đối thủ smash.</li>
</ul>

<p>Ngoài ra, đừng bỏ qua bề mặt <strong>Raw Carbon T700 nhám</strong>. Nhờ độ nhám tự nhiên của sợi carbon, khi bạn miết bóng tạo xoáy lên (topspin), bóng sẽ cuộn xuống rất nhanh trong sân thay vì bay thẳng ra ngoài. Ai đang định sắm cây vợt đầu tay có thể dùng nút <em>So sánh</em> trên trang sản phẩm để đặt 2–3 mẫu cạnh nhau xem chênh lệch giá và độ dày trước khi chốt nhé.</p>
HTML,
    ],
    [
        'cat'   => 'review-dung-cu',
        'slug'  => 'kinh-nghiem-chon-giay-chay-bo-hang-ngay-khong-bi-dau-ong-dong',
        'title' => 'Chạy bộ 5km mỗi sáng bị đau ống đồng: Đổi đúng đôi giày đệm êm mới thấy chạy bộ nhẹ nhàng đến thế',
        'cover' => pickImage($pdo, 'nike-pegasus-41', 'giay-the-thao'),
        'excerpt' => 'Trước đây mình cứ tưởng chạy bộ đau ống đồng là do thể lực yếu. Hóa ra 70% nguyên nhân lại nằm ở đôi giày thời trang đế cứng mình mang suốt 2 tháng đầu.',
        'days_ago' => 7,
        'content' => <<<HTML
<p>Đợt đầu năm đặt mục tiêu chạy đều 5km mỗi sáng trước khi đi làm để lấy lại thể lực đánh cầu cho bền. Tuần đầu còn hăng, sang tuần thứ ba bắt đầu thấy đau dọc hai bên xương ống đồng, bước xuống cầu thang còn nhăn mặt. Lên hội chạy bộ hỏi mới biết mình đang mang nhầm đôi sneaker đi chơi đế phẳng lì, không có đệm hấp thụ chấn động khi tiếp đất trên mặt nhựa đường.</p>

<h3>Tiêu chí chọn đôi "Daily Trainer" cho người chạy phong trào</h3>
<p>Nếu bạn chưa chạy đua sub-3 Marathon mà chỉ cần một đôi giày bền bỉ, êm ái cho cự ly 5–15km mỗi tuần, đừng vội mua giày đế carbon quá đắt và kén dáng chạy. Thay vào đó, hãy tìm một đôi <em>Daily Trainer</em> cân bằng giữa độ êm và độ ổn định như <a href="/products/nike-pegasus-41"><strong>Nike Pegasus 41</strong></a> hoặc dòng <a href="/products/adidas-ultraboost-5"><strong>Adidas Ultraboost</strong></a>:</p>
<ul>
  <li><strong>Độ nảy vừa phải, không quá lún:</strong> Đệm quá mềm chạy lâu sẽ mỏi bắp chân, còn đệm đàn hồi tốt giúp guồng chân đều và bảo vệ khớp gối trên mặt đường bê tông.</li>
  <li><strong>Thân lưới thoáng khí:</strong> Thời tiết Sài Gòn và Hà Nội chạy sáng vẫn rất nhanh nóng chân, vải lưới thoáng giúp hạn chế phồng rộp ngón chân.</li>
  <li><strong>Chừa dư 0.5–1cm ở mũi giày:</strong> Sau 30 phút chạy, bàn chân sẽ hơi nở ra do dồn máu. Chọn size hơi rộng nhẹ sẽ giúp bạn không bao giờ bị đen móng chân.</li>
</ul>

<p>Thay đôi giày chuẩn xong, kết hợp khởi động kỹ cổ chân 5 phút trước khi chạy, cảm giác đau ống đồng biến mất hẳn sau đúng 1 tuần. Anh em nhớ giữ đôi giày chạy riêng và đôi giày sân cầu riêng nhé, vừa bền giày vừa bảo vệ khớp lâu dài.</p>
HTML,
    ],
    [
        'cat'   => 'cau-long',
        'slug'  => 'meo-bao-quan-vot-cau-long-va-cuoc-ben-lau-it-dut-luoi',
        'title' => '5 thói quen nhỏ giúp vợt cầu lông bền gấp đôi và cước lâu chùng hơn hẳn (nhiều người vẫn hay quên)',
        'cover' => pickImage($pdo, 'vot-cau-long-victor-drivex-12-o-zheng-siwei', 'vot-cau-long'),
        'excerpt' => 'Cây vợt vài triệu đôi khi không gãy vì va chạm mạnh trên sân, mà xuống cấp âm thầm chỉ vì cách mình cất trong cốp xe hay để quên cắt lưới khi bị đứt giữa trận.',
        'days_ago' => 9,
        'content' => <<<HTML
<p>Nhiều anh em thắc mắc sao cùng một mã cước và cùng mức căng 10.5kg mà người đánh cả tháng mới đứt, còn mình đánh chưa tới 2 tuần đã thấy cước chùng hẳn hoặc sập khung nhẹ. Thật ra tuổi thọ của cây vợt phụ thuộc rất lớn vào mấy thói quen nhỏ ngay sau khi rời sân:</p>

<ol>
  <li><strong>Đứt cước trên sân là phải cắt bỏ toàn bộ lưới ngay lập tức:</strong> Đừng để nguyên mặt lưới bị đứt 1 dây rồi bỏ vào túi mang về nhà. Khi mất cân bằng lực kéo giữa dây dọc và dây ngang, khung carbon rất dễ bị méo hoặc nứt ngầm ở góc 2 giờ và 10 giờ. Hãy cắt đối xứng từ tâm ra ngoài ngay khi đứt.</li>
  <li><strong>Tuyệt đối không để vợt trong cốp xe máy hoặc cốp ô tô dưới trời nắng:</strong> Nhiệt độ trong cốp xe trưa hè có thể lên trên 55°C, làm lớp nhựa tổng hợp trong sợi carbon bị giòn và khiến cước mất lực đàn hồi cực nhanh.</li>
  <li><strong>Thay gen (lỗ luồn cước) định kỳ sau 3–4 lần đan:</strong> Gen bị mòn hoặc nứt cạnh sẽ cứa trực tiếp vào sợi cước mới đan, khiến bạn vừa đánh được vài buổi đã đứt ngang rất phí tiền.</li>
  <li><strong>Thay quấn cán sau 2–3 tuần đánh đều:</strong> Quấn cán cũ thấm mồ hôi lâu ngày không chỉ trơn dễ tuột vợt lúc đập mạnh mà còn làm ẩm mục phần cán gỗ bên trong.</li>
  <li><strong>Dùng bao vợt hoặc balo có ngăn cách nhiệt riêng:</strong> Tránh để chung vợt với chai nước lạnh đọng hơi ẩm hay chìa khóa cọ xước sơn khung.</li>
</ol>

<p>Mấy món nhỏ như quấn cán, cước dự phòng hay balo cách nhiệt đều có sẵn trong mục <em>Phụ kiện thể thao</em> trên SportHub. Hôm nào đi đánh sân quên mang đồ, bạn cứ đặt trước trên web rồi chọn nhận ngay tại quầy cụm sân trước giờ vào sân là có đủ đồ nghề liền.</p>
HTML,
    ],
];

$stmtFindPost = $pdo->prepare("SELECT id FROM posts WHERE slug = ? LIMIT 1");
$stmtInsPost = $pdo->prepare("
    INSERT INTO posts (
        author_id, category_id, title, slug, excerpt, content, cover_image_url, status, published_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'published', DATE_SUB(NOW(), INTERVAL ? DAY))
");

$inserted = 0;
foreach ($posts as $p) {
    $stmtFindPost->execute([$p['slug']]);
    if ($stmtFindPost->fetchColumn()) {
        continue;
    }
    $catId = $catMap[$p['cat']] ?? reset($catMap);
    $stmtInsPost->execute([
        $authorId,
        $catId,
        $p['title'],
        $p['slug'],
        $p['excerpt'],
        $p['content'],
        $p['cover'],
        (int)$p['days_ago'],
    ]);
    $inserted++;
}

$totalPosts = (int)$pdo->query("SELECT COUNT(*) FROM posts WHERE status = 'published'")->fetchColumn();
$totalCats = (int)$pdo->query("SELECT COUNT(*) FROM post_categories")->fetchColumn();
echo "HOÀN TẤT! Đã thêm {$inserted} bài viết mới.\n";
echo "Tổng danh mục Cộng đồng: {$totalCats} | Tổng bài viết đã xuất bản: {$totalPosts}\n";
