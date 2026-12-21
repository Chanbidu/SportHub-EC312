<?php

declare(strict_types=1);

/**
 * Migration 020:
 * 1. Create "Tin tức thể thao" category in post_categories.
 * 2. Update all 6 existing community posts with 100% unique local editorial WebP covers.
 * 3. Insert / upsert 5 latest December 2026 sports news articles with unique covers.
 * 4. Update all 10 courts with 100% unique local architectural WebP primary photos
 *    and clean same-sport local gallery rows in court_images (zero duplicates, zero external links).
 */

require_once __DIR__ . '/config.php';

$db = (new Database())->getConnection();
$db->beginTransaction();

try {
    // 1. Ensure category "Tin tức thể thao" exists
    $catSlug = 'tin-tuc-the-thao';
    $stmt = $db->prepare('SELECT id FROM post_categories WHERE slug = :slug LIMIT 1');
    $stmt->execute([':slug' => $catSlug]);
    $newsCatId = $stmt->fetchColumn();

    if (!$newsCatId) {
        $insCat = $db->prepare(
            'INSERT INTO post_categories (name, slug, description)
             VALUES (:name, :slug, :description)'
        );
        $insCat->execute([
            ':name' => 'Tin tức thể thao',
            ':slug' => $catSlug,
            ':description' => 'Điểm tin giải đấu nổi bật, kết quả quốc tế & phong trào thể thao Việt Nam mới nhất.',
        ]);
        $newsCatId = (int) $db->lastInsertId();
    } else {
        $newsCatId = (int) $newsCatId;
    }

    // Resolve admin/editorial author (fallback to first admin or user 8)
    $authorId = (int) ($db->query("SELECT user_id FROM users WHERE role = 'admin' ORDER BY user_id ASC LIMIT 1")->fetchColumn() ?: 8);

    // 2. Update existing 6 community posts with 100% unique bespoke covers
    $existingCovers = [
        1 => '/uploads/community/post-01-racket-flex.webp',
        2 => '/uploads/community/post-02-court-shoes.webp',
        3 => '/uploads/community/post-03-table-tennis.webp',
        4 => '/uploads/community/post-04-pickleball-paddle.webp',
        5 => '/uploads/community/post-05-morning-run.webp',
        6 => '/uploads/community/post-06-stringing-care.webp',
    ];
    $updPost = $db->prepare('UPDATE posts SET cover_image_url = :cover WHERE id = :id');
    foreach ($existingCovers as $postId => $coverUrl) {
        $updPost->execute([':cover' => $coverUrl, ':id' => $postId]);
    }

    // 3. Upsert 5 latest December 2026 sports news articles (newest first -> populates Hero 01 + Dispatch 02..05)
    $newsArticles = [
        [
            'slug' => 'dt-viet-nam-vo-dich-asean-cup-2026-hanh-trinh-nghet-tho',
            'title' => 'ĐT Việt Nam đăng quang ASEAN Cup 2026: Bản lĩnh nhà vua sau 180 phút chung kết rực lửa với Thái Lan',
            'excerpt' => 'Hòa 2-2 ở lượt về trên chảo lửa Mỹ Đình để thắng chung cuộc 4-2, thầy trò HLV Kim Sang-sik chính thức mang về chiếc cúp vô địch Đông Nam Á thứ 4 trong lịch sử bóng đá Việt Nam.',
            'cover_image_url' => '/uploads/community/news-01-asean-cup.webp',
            'published_at' => '2026-12-20 09:30:00',
            'content' => <<<'HTML'
<p>Đêm chung kết lượt về ASEAN Cup 2026 trên sân vận động Quốc gia Mỹ Đình đã khép lại bằng một kịch bản giàu cảm xúc bậc nhất trong lịch sử bóng đá khu vực. Giữ lợi thế thắng 2-0 ở lượt đi, đội tuyển Việt Nam dưới sự dẫn dắt của HLV Kim Sang-sik đã đứng vững trước sức ép nghẹt thở của tuyển Thái Lan để khép lại trận lượt về với tỷ số hòa 2-2, qua đó đăng quang đầy thuyết phục với tổng tỷ số <strong>4-2</strong>.</p>

<h2>Bản lĩnh trong thời khắc sinh tử tại Mỹ Đình</h2>
<p>Khác với lối nhập cuộc thận trọng thường thấy ở các trận cầu lớn, cả hai đội đều đẩy cao nhịp độ ngay sau tiếng còi khai cuộc. Thái Lan buộc phải dâng cao đội hình tìm bàn gỡ và tạo ra không ít sóng gió ở nửa cuối hiệp một. Tuy nhiên, cấu trúc phòng ngự 3 trung vệ kỷ luật cùng khả năng chuyển trạng thái sắc bén ở hai biên đã giúp tuyển Việt Nam tung ra những đòn phản công chí mạng.</p>

<blockquote>“Chiếc cúp này thuộc về tập thể chưa bao giờ bỏ cuộc trong từng pha tranh chấp 50-50. Khán đài rực đỏ tại Mỹ Đình đã tiếp cho toàn đội thứ năng lượng phi thường suốt 90 phút.” — HLV Kim Sang-sik chia sẻ sau lễ nâng cúp.</blockquote>

<h2>Những con số biết nói của chức vô địch lần thứ 4</h2>
<ul>
  <li><strong>Bất bại cả giải đấu:</strong> ĐT Việt Nam duy trì mạch bất bại từ vòng bảng tới chung kết với hiệu suất ghi bàn trung bình 2,25 bàn/trận.</li>
  <li><strong>Hàng thủ chắc chắn nhất giải:</strong> Hệ thống pressing tầm trung giảm đáng kể số cú sút trong vòng cấm mà đối thủ tạo ra.</li>
  <li><strong>Thế hệ kế cận trưởng thành:</strong> Nhiều gương mặt U23 được trao cơ hội đá chính ở những trận knock-out đã cho thấy sự điềm tĩnh đáng kinh ngạc.</li>
</ul>

<h2>Cơn sốt bóng đá phong trào lan tỏa dịp cuối năm</h2>
<p>Ngay sau tiếng còi mãn cuộc, không khí ăn mừng phủ kín các tuyến phố từ Hà Nội, Đà Nẵng đến TP.HCM. Tại hệ thống sân bóng mini SportHub, lượng đặt lịch giao hữu buổi tối cuối tuần tăng vọt trong những ngày qua. Nếu anh em muốn “lên kèo” ngay tuần này cùng đồng đội, đừng quên <a href="/courts">xem khung giờ trống trên hệ thống đặt sân SportHub</a> hoặc chọn thêm <a href="/products">giày đá bóng sân cỏ nhân tạo chính hãng</a> để sẵn sàng ra sân với phong độ tốt nhất.</p>
HTML,
        ],
        [
            'slug' => 'bwf-world-tour-finals-2026-hang-chau-vietnam-open-super-100',
            'title' => 'Khép lại BWF World Tour Finals 2026 tại Hàng Châu và cột mốc lịch sử đưa Vietnam Open lên hạng Super 100',
            'excerpt' => 'Từ trận chung kết đơn nữ đỉnh cao giữa Chen Yu Fei và Wang Zhi Yi tới tin vui Vietnam Open tại TP.HCM được BWF nâng cấp lên hệ thống Super 100 từ mùa giải 2027.',
            'cover_image_url' => '/uploads/community/news-02-bwf-finals.webp',
            'published_at' => '2026-12-19 16:00:00',
            'content' => <<<'HTML'
<p>Tuần lễ cầu lông đỉnh cao cuối cùng của năm 2026 tại Nhà thi đấu Olympic Hàng Châu (Trung Quốc) đã chính thức khép lại với hàng loạt màn đối đầu mãn nhãn thuộc khuôn khổ <strong>BWF World Tour Finals 2026</strong>. Điểm nhấn lớn nhất của ngày chung kết là cuộc nội chiến đơn nữ giàu tốc độ và chiến thuật giữa hai tay vợt hàng đầu Trung Quốc: <strong>Chen Yu Fei</strong> và <strong>Wang Zhi Yi</strong>.</p>

<h2>Nhịp độ tấn công mới định hình cầu lông đỉnh cao 2026</h2>
<p>Quan sát toàn bộ 5 nội dung chung kết tại Hàng Châu năm nay, giới chuyên môn dễ dàng nhận ra sự dịch chuyển rõ rệt trong cách vận hành trận đấu: các pha cầu bền đơn thuần đang nhường chỗ cho những chuỗi bắt lưới sớm, gài cầu sát mép lưới kết hợp cú bật đập chéo góc có tốc độ cầu vượt ngưỡng 400 km/h.</p>

<ul>
  <li><strong>Giày sân bám đa hướng:</strong> Những pha đổi trụ gấp liên tục đòi hỏi bộ đế cao su non kết hợp thanh chống xoắn carbon nhằm bảo vệ cổ chân tuyệt đối.</li>
  <li><strong>Vợt cân bằng đầu – tốc độ vung nhanh:</strong> Ngay cả ở nội dung đơn, xu hướng chọn thân vợt đàn hồi gọn để phản tạt ngang lưới ngày càng rõ rệt.</li>
</ul>

<h2>Tin vui lịch sử cho người hâm mộ Việt Nam: Vietnam Open chuẩn bị bước sang kỷ nguyên mới</h2>
<p>Song hành cùng giai đoạn tổng kết mùa giải của Liên đoàn Cầu lông Thế giới (BWF), cộng đồng cầu lông trong nước đón nhận tin vui lớn khi giải <strong>Vietnam Open tổ chức tại TP.HCM</strong> tiếp tục khẳng định vị thế trong hệ thống <strong>BWF World Tour Super 100</strong> hướng tới chu kỳ 2027–2030 với quỹ thưởng và tiêu chuẩn truyền hình được nâng tầm.</p>

<blockquote>Việc duy trì và nâng chuẩn giải đấu thuộc hệ thống World Tour ngay tại sân nhà mở ra cơ hội tích lũy điểm xếp hạng thế giới vô giá cho thế hệ tay vợt trẻ Việt Nam mà không phải tốn quá nhiều chi phí di chuyển quốc tế.</blockquote>

<p>Anh em đam mê cầu lông phong trào muốn nâng cấp bộ vũ khí theo đúng tiêu chuẩn thi đấu hiện đại có thể tham khảo ngay bộ sưu tập <a href="/products">vợt và giày cầu lông Yonex, Victor, Li-Ning tại SportHub</a>, hoặc <a href="/courts">đặt sân cầu lông thảm tiêu chuẩn</a> tại TP.HCM và Đà Nẵng để tập luyện ngay hôm nay.</p>
HTML,
        ],
        [
            'slug' => 'pickleball-dai-hoi-the-thao-toan-quoc-2026-ly-hoang-nam',
            'title' => 'Pickleball bùng nổ tại Đại hội Thể thao Toàn quốc lần thứ X: Dấu ấn Lý Hoàng Nam và cột mốc 4.000 sân cả nước',
            'excerpt' => 'Lần đầu góp mặt trong chương trình thi đấu chính thức của Đại hội bế mạc ngày 12/12/2026, Pickleball chứng kiến sức nóng chưa từng có từ khán đài cho tới phong trào đặt sân cuối tuần.',
            'cover_image_url' => '/uploads/community/news-03-pickleball-vn.webp',
            'published_at' => '2026-12-18 11:15:00',
            'content' => <<<'HTML'
<p>Khép lại vào trung tuần tháng 12/2026, <strong>Đại hội Thể thao Toàn quốc lần thứ X</strong> ghi dấu một bước ngoặt đáng nhớ đối với thể thao hiện đại Việt Nam: lần đầu tiên <strong>Pickleball</strong> được đưa vào chương trình tranh huy chương chính thức. Không phụ sự kỳ vọng, các ngày thi đấu liên tục chật kín khán giả và thu hút hàng trăm nghìn lượt theo dõi trực tuyến.</p>

<h2>Sức hút từ những tay vợt ngôi sao chuyển sang Pickleball</h2>
<p>Tâm điểm của môn thi đấu mới gọi tên <strong>Lý Hoàng Nam</strong> cùng dàn vận động viên có nền tảng quần vợt và bóng bàn xuất sắc. Khả năng đọc hướng bóng sớm, cổ tay linh hoạt trong các loạt đấu <em>dink</em> sát khu vực Kitchen (Non-Volley Zone) cùng những cú đánh thứ 3 (<em>third-shot drop</em>) chuẩn xác đã nâng chất lượng chuyên môn của giải lên tầm khu vực.</p>

<h2>Hạ tầng cả nước chính thức vượt mốc 4.000 sân chơi</h2>
<p>Theo thống kê từ các liên đoàn địa phương và hệ thống quản lý sân thể thao cuối năm 2026, số lượng sân Pickleball tiêu chuẩn tại Việt Nam đã vượt ngưỡng <strong>4.000 sân</strong>, phủ rộng từ Hà Nội, TP.HCM, Đà Nẵng cho đến Hạ Long, Cần Thơ và các đô thị vệ tinh.</p>

<ul>
  <li><strong>Sân có mái che lên ngôi:</strong> Người chơi Việt Nam ngày càng ưu tiên các cụm sân có mái vòm thoáng gió, chống nắng gắt buổi chiều và đảm bảo lịch đánh cố định bất kể thời tiết.</li>
  <li><strong>Trình độ cộng đồng phân tầng rõ:</strong> Các giải đấu phong trào đã bắt đầu áp dụng hệ điểm DUPR minh bạch giúp các cặp đôi tìm đối thủ ngang trình dễ dàng hơn.</li>
</ul>

<p>Nếu bạn đang tìm địa điểm đánh Pickleball đạt chuẩn mặt sân acrylic có đèn tối, hãy khám phá ngay các cụm <a href="/courts">sân SportHub Pickleball Tân Sơn Hòa, Mỹ Đình và Bãi Cháy</a>, đồng thời ghé <a href="/products">danh mục vợt Pickleball carbon chính hãng</a> để chọn cây vợt phù hợp nhất với lối đánh của mình.</p>
HTML,
        ],
        [
            'slug' => 'felet-vietnam-international-series-2026-hue-cau-long-doi',
            'title' => 'Dư âm Felet Vietnam International Series 2026 tại Huế: 3 ngôi Á quân đánh đôi và bài học tốc độ hiện đại',
            'excerpt' => 'Các cặp đôi Việt Nam tạo nên những màn rượt đuổi nghẹt thở tại Cố đô Huế đầu tháng 12, hé lộ xu hướng chọn vợt 4U tốc độ cao trong lối đánh đôi hiện đại.',
            'cover_image_url' => '/uploads/community/news-04-badminton-doubles.webp',
            'published_at' => '2026-12-16 14:20:00',
            'content' => <<<'HTML'
<p>Giải cầu lông quốc tế <strong>Felet Vietnam International Series 2026</strong> tổ chức tại thành phố Huế (kết thúc ngày 6/12/2026) đã mang đến bầu không khí cuồng nhiệt cho người hâm mộ miền Trung. Quy tụ hơn 250 tay vợt đến từ 15 quốc gia và vùng lãnh thổ, giải đấu là bài kiểm tra quan trọng cho dàn vận động viên trẻ Việt Nam trước thềm mùa giải 2027.</p>

<h2>3 trận chung kết đánh đôi đầy quả cảm của chủ nhà</h2>
<p>Dù chưa thể bước lên bục cao nhất trước các đối thủ giàu kinh nghiệm từ Indonesia, Malaysia và Đài Bắc Trung Hoa, đoàn chủ nhà Việt Nam vẫn để lại dấu ấn đậm nét với <strong>3 ngôi Á quân ở các nội dung đánh đôi</strong>. Điểm sáng lớn nhất là tâm lý thi đấu tự tin, sẵn sàng đôi công phẳng mặt lưới ngay ở những điểm số 19–19 căng thẳng.</p>

<blockquote>“Khoảng cách về sức mạnh cú đập giữa cầu lông Việt Nam và nhóm đầu Đông Nam Á đã thu hẹp rất nhiều. Khác biệt bây giờ nằm ở 3 chạm đầu tiên sau giao cầu và khả năng giữ cự ly luân chuyển đội hình.” — Nhận định từ ban huấn luyện sau giải.</blockquote>

<h2>Bài học rút ra cho anh em đánh đôi phong trào</h2>
<p>Từ những trận cầu thực chiến tại Huế, người chơi cầu lông phong trào có thể áp dụng ngay 3 nguyên tắc vàng để cải thiện hiệu quả đánh đôi:</p>
<ol>
  <li><strong>Ưu tiên vợt 4U (80–84g) đầu cân bằng hoặc hơi nặng nhẹ:</strong> Giúp xoay chuyển từ thủ sang phản tạt cầu ngang nhanh hơn rõ rệt so với vợt 3U quá nặng đầu.</li>
  <li><strong>Tập trung vào chạm cầu thứ 2 và thứ 3:</strong> Trả giao cầu gài sát biên hoặc đẩy sâu thẳng nách đối phương sẽ mở ra cơ hội dứt điểm cho người đứng sau.</li>
  <li><strong>Chọn mức căng cước vừa lực cổ tay:</strong> Mức 10,5 – 11 kg giúp giữ độ nảy ổn định trong suốt 2 giờ đánh mà không gây mỏi vai.</li>
</ol>

<p>Bạn có thể trải nghiệm trực tiếp những mẫu <a href="/products">vợt cầu lông đánh đôi tốc độ cao tại SportHub</a> và <a href="/courts">đặt lịch sân cầu lông gần nhất</a> để luyện bài tập phản tạt cùng đồng đội tuần này.</p>
HTML,
        ],
        [
            'slug' => 'pickleball-world-cup-2026-da-nang-xu-huong-vot-giay-2027',
            'title' => 'Nhìn lại Pickleball World Cup 2026 tại Đà Nẵng: Ngôi Á quân lịch sử của Việt Nam và chuẩn trang bị mùa 2027',
            'excerpt' => 'Hơn 80 quốc gia hội tụ bên bờ biển Đà Nẵng cùng tấm HCB giàu cảm xúc của tuyển Việt Nam đã định hình lại tiêu chuẩn vợt carbon 16mm và giày sân cứng cho cộng đồng.',
            'cover_image_url' => '/uploads/community/news-05-pickleball-danang.webp',
            'published_at' => '2026-12-14 10:00:00',
            'content' => <<<'HTML'
<p>Mùa thu – đông năm 2026 đánh dấu sự kiện chưa từng có tiền lệ của thể thao bãi biển và thể thao vợt Đông Nam Á khi <strong>Đà Nẵng đăng cai Pickleball World Cup 2026</strong> với sự góp mặt của đại diện từ hơn <strong>80 quốc gia và vùng lãnh thổ</strong>. Giữa hàng loạt cường quốc lớn, đội tuyển Pickleball Việt Nam đã tạo nên cơn địa chấn khi tiến thẳng vào chung kết và giành <strong>Huy chương Bạc lịch sử</strong> trước đội tuyển Mỹ.</p>

<h2>Từ sân chơi phong trào tới vị thế cường quốc châu Á</h2>
<p>Thành công vang dội tại Đà Nẵng không phải là sự ngẫu nhiên. Sự kết hợp giữa phản xạ nhanh của người chơi cầu lông, cảm giác xoáy tinh tế của bóng bàn và lực đánh nền tảng từ quần vợt đã tạo nên phong cách Pickleball rất riêng của Việt Nam: mềm mại ở khu vực bếp nhưng bùng nổ tốc độ trong các pha counter-attack.</p>

<h2>3 xu hướng trang bị Pickleball thống trị mùa giải 2027</h2>
<p>Quan sát trang bị của các tay vợt hàng đầu góp mặt tại Đà Nẵng, người chơi phong trào sẽ thấy rõ 3 tiêu chuẩn đang dẫn dắt thị trường:</p>
<ul>
  <li><strong>Mặt vợt Raw Carbon Fiber T700 lõi 16mm:</strong> Cân bằng hoàn hảo giữa độ bám xoáy topspin và khả năng triệt tiêu rung khi đỡ những cú drive uy lực từ đối thủ.</li>
  <li><strong>Giày sân cứng (Court Shoes) chuyên dụng:</strong> Mặt sân acrylic ngoài trời tại Việt Nam có độ nhám cao, đòi hỏi mũi giày gia cố chống mài mòn khi kéo chân và đệm gót ổn định khi đổi hướng ngang.</li>
  <li><strong>Quấn cán thấm hút & bóng đạt chuẩn thi đấu ngoài trời 40 lỗ:</strong> Chi tiết nhỏ nhưng quyết định cảm giác kiểm soát bóng trong điều kiện khí hậu nóng ẩm.</li>
</ul>

<p>Sẵn sàng bước vào mùa giải 2027 cùng cộng đồng SportHub? Khám phá ngay <a href="/products">bộ sưu tập vợt Pickleball & giày sân cứng chính hãng</a> hoặc <a href="/courts">đặt cụm sân gần bạn chỉ với 30 giây</a>.</p>
HTML,
        ],
    ];

    $checkSlug = $db->prepare('SELECT id FROM posts WHERE slug = :slug LIMIT 1');
    $insertNews = $db->prepare(
        "INSERT INTO posts (author_id, category_id, title, slug, excerpt, content, cover_image_url, status, published_at, created_at, updated_at)
         VALUES (:author_id, :category_id, :title, :slug, :excerpt, :content, :cover_image_url, 'published', :published_at, :created_at, :updated_at)"
    );
    $updateNews = $db->prepare(
        "UPDATE posts
         SET category_id = :category_id,
             title = :title,
             excerpt = :excerpt,
             content = :content,
             cover_image_url = :cover_image_url,
             status = 'published',
             published_at = :published_at,
             updated_at = NOW()
         WHERE id = :id"
    );

    $insertedIds = [];
    foreach ($newsArticles as $article) {
        $checkSlug->execute([':slug' => $article['slug']]);
        $existingId = $checkSlug->fetchColumn();
        if ($existingId) {
            $updateNews->execute([
                ':category_id' => $newsCatId,
                ':title' => $article['title'],
                ':excerpt' => $article['excerpt'],
                ':content' => $article['content'],
                ':cover_image_url' => $article['cover_image_url'],
                ':published_at' => $article['published_at'],
                ':id' => (int) $existingId,
            ]);
            $insertedIds[] = (int) $existingId;
        } else {
            $insertNews->execute([
                ':author_id' => $authorId,
                ':category_id' => $newsCatId,
                ':title' => $article['title'],
                ':slug' => $article['slug'],
                ':excerpt' => $article['excerpt'],
                ':content' => $article['content'],
                ':cover_image_url' => $article['cover_image_url'],
                ':published_at' => $article['published_at'],
                ':created_at' => $article['published_at'],
                ':updated_at' => $article['published_at'],
            ]);
            $insertedIds[] = (int) $db->lastInsertId();
        }
    }

    // 4. Update all 10 courts with 100% unique primary local WebP images + clean same-sport local galleries
    $courtMedia = [
        1 => [
            'primary' => '/uploads/courts/court-01-xuan-hoa-badminton.webp',
            'gallery' => [
                '/uploads/courts/court-01-xuan-hoa-badminton.webp',
                '/uploads/courts/court-05-an-phu-badminton.webp',
                '/uploads/courts/court-09-hai-chau-badminton.webp',
                '/uploads/courts/gallery-badminton-rally.webp',
            ],
        ],
        2 => [
            'primary' => '/uploads/courts/court-02-tan-son-hoa-pickleball.webp',
            'gallery' => [
                '/uploads/courts/court-02-tan-son-hoa-pickleball.webp',
                '/uploads/courts/court-06-my-dinh-pickleball.webp',
                '/uploads/courts/court-10-bai-chay-pickleball.webp',
                '/uploads/community/news-05-pickleball-danang.webp',
            ],
        ],
        3 => [
            'primary' => '/uploads/courts/court-03-thu-duc-football.webp',
            'gallery' => [
                '/uploads/courts/court-03-thu-duc-football.webp',
                '/uploads/courts/court-07-hoa-xuan-football.webp',
                '/uploads/courts/gallery-football-aerial.webp',
                '/uploads/courts/gallery-football-walkway.webp',
            ],
        ],
        4 => [
            'primary' => '/uploads/courts/court-04-cau-giay-tennis.webp',
            'gallery' => [
                '/uploads/courts/court-04-cau-giay-tennis.webp',
                '/uploads/courts/court-08-ninh-kieu-tennis.webp',
                '/uploads/courts/gallery-tennis-serve.webp',
                '/uploads/courts/gallery-tennis-racket.webp',
            ],
        ],
        5 => [
            'primary' => '/uploads/courts/court-05-an-phu-badminton.webp',
            'gallery' => [
                '/uploads/courts/court-05-an-phu-badminton.webp',
                '/uploads/courts/court-01-xuan-hoa-badminton.webp',
                '/uploads/courts/court-09-hai-chau-badminton.webp',
                '/uploads/courts/gallery-badminton-rally.webp',
            ],
        ],
        6 => [
            'primary' => '/uploads/courts/court-06-my-dinh-pickleball.webp',
            'gallery' => [
                '/uploads/courts/court-06-my-dinh-pickleball.webp',
                '/uploads/courts/court-02-tan-son-hoa-pickleball.webp',
                '/uploads/courts/court-10-bai-chay-pickleball.webp',
                '/uploads/community/news-05-pickleball-danang.webp',
            ],
        ],
        7 => [
            'primary' => '/uploads/courts/court-07-hoa-xuan-football.webp',
            'gallery' => [
                '/uploads/courts/court-07-hoa-xuan-football.webp',
                '/uploads/courts/court-03-thu-duc-football.webp',
                '/uploads/courts/gallery-football-aerial.webp',
                '/uploads/courts/gallery-football-walkway.webp',
            ],
        ],
        8 => [
            'primary' => '/uploads/courts/court-08-ninh-kieu-tennis.webp',
            'gallery' => [
                '/uploads/courts/court-08-ninh-kieu-tennis.webp',
                '/uploads/courts/court-04-cau-giay-tennis.webp',
                '/uploads/courts/gallery-tennis-serve.webp',
                '/uploads/courts/gallery-tennis-racket.webp',
            ],
        ],
        9 => [
            'primary' => '/uploads/courts/court-09-hai-chau-badminton.webp',
            'gallery' => [
                '/uploads/courts/court-09-hai-chau-badminton.webp',
                '/uploads/courts/court-01-xuan-hoa-badminton.webp',
                '/uploads/courts/court-05-an-phu-badminton.webp',
                '/uploads/courts/gallery-badminton-rally.webp',
            ],
        ],
        10 => [
            'primary' => '/uploads/courts/court-10-bai-chay-pickleball.webp',
            'gallery' => [
                '/uploads/courts/court-10-bai-chay-pickleball.webp',
                '/uploads/courts/court-02-tan-son-hoa-pickleball.webp',
                '/uploads/courts/court-06-my-dinh-pickleball.webp',
                '/uploads/community/news-05-pickleball-danang.webp',
            ],
        ],
    ];

    $updCourt = $db->prepare('UPDATE courts SET image_url = :img WHERE court_id = :id');
    $delGallery = $db->prepare('DELETE FROM court_images WHERE court_id = :id');
    $insGallery = $db->prepare(
        'INSERT INTO court_images (court_id, image_url, sort_order) VALUES (:court_id, :image_url, :sort_order)'
    );

    foreach ($courtMedia as $courtId => $cfg) {
        $updCourt->execute([':img' => $cfg['primary'], ':id' => $courtId]);
        $delGallery->execute([':id' => $courtId]);
        foreach ($cfg['gallery'] as $idx => $gUrl) {
            $insGallery->execute([
                ':court_id' => $courtId,
                ':image_url' => $gUrl,
                ':sort_order' => $idx + 1,
            ]);
        }
    }

    $db->commit();

    // Verification summary
    $postStats = $db->query("SELECT COUNT(*) AS total, COUNT(DISTINCT cover_image_url) AS uniq FROM posts WHERE status = 'published'")->fetch();
    $courtStats = $db->query("SELECT COUNT(*) AS total, COUNT(DISTINCT image_url) AS uniq FROM courts WHERE status = 'active'")->fetch();
    $extCount = (int) $db->query("SELECT COUNT(*) FROM court_images WHERE image_url LIKE 'http%'")->fetchColumn();

    echo "MIGRATION 020 SUCCESS\n";
    echo "News category ID: {$newsCatId}\n";
    echo "News article IDs: " . implode(', ', $insertedIds) . "\n";
    echo "Published posts: {$postStats['total']} total / {$postStats['uniq']} unique covers\n";
    echo "Active courts: {$courtStats['total']} total / {$courtStats['uniq']} unique primary images\n";
    echo "External http court_images remaining: {$extCount}\n";
} catch (Throwable $e) {
    if ($db->inTransaction()) {
        $db->rollBack();
    }
    fwrite(STDERR, 'MIGRATION 020 FAILED: ' . $e->getMessage() . PHP_EOL);
    exit(1);
}
