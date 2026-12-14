<?php

declare(strict_types=1);

require_once __DIR__ . '/../database/config.php';

/**
 * SportHub AI Chat Advisor Service
 *
 * Provides:
 * - Live MySQL RAG retrieval (products, brands, categories, coupons, O2O stores)
 * - Vietnamese intent, sport, brand, playstyle, and budget extraction
 * - Brand-diversified product ranking
 * - Focused sports-retail domain system prompt (for Gemini / Groq LLMs)
 * - High-IQ built-in local Sports Reasoning Engine (works even with zero external API keys)
 * - Contextual follow-up suggestion chips
 */
final class ChatAdvisorService
{
    private ?PDO $pdo = null;

    public function __construct(?PDO $pdo = null)
    {
        if ($pdo instanceof PDO) {
            $this->pdo = $pdo;
            return;
        }

        try {
            $db = new Database();
            $this->pdo = $db->getConnection();
        } catch (Throwable $e) {
            $this->pdo = null;
        }
    }

    /**
     * Build full RAG context, recommended products, and follow-up suggestions.
     *
     * @param string $message
     * @param array<int, array{role:string, content:string}> $conversation
     * @return array<string, mixed>
     */
    public function buildAdviceContext(string $message, array $conversation = []): array
    {
        $analysis = $this->analyzeQuery($message, $conversation);
        $products = [];
        $coupons = [];
        $stores = [];
        $catalogStats = $this->fetchCatalogOverview();

        if ($this->pdo instanceof PDO) {
            if (
                empty($analysis['is_policy_question'])
                && (
                    $analysis['wants_products']
                    || (!empty($analysis['brand_slugs']) && empty($analysis['is_pure_knowledge']))
                    || $analysis['min_price'] !== null
                    || $analysis['max_price'] !== null
                    || (!empty($analysis['keywords']) && empty($analysis['is_pure_knowledge']))
                )
            ) {
                $products = $this->retrieveMatchingProducts($analysis, 4);
            }

            if ($analysis['wants_voucher'] || !empty($products)) {
                $coupons = $this->fetchActiveCoupons();
            }

            if ($analysis['wants_store_o2o']) {
                $stores = $this->fetchActiveStores();
            }
        }

        $contextBlock = $this->formatContextBlock($analysis, $products, $coupons, $stores, $catalogStats);
        $quickReplies = $this->buildQuickReplies($analysis, $products);

        return [
            'analysis' => $analysis,
            'recommended_products' => $products,
            'coupons' => $coupons,
            'stores' => $stores,
            'context_block' => $contextBlock,
            'quick_replies' => $quickReplies,
        ];
    }

    /**
     * Focused, high-IQ sports retail consultant system prompt for LLM providers (Gemini / Groq).
     */
    public function buildSystemPrompt(string $contextBlock): string
    {
        return implode("\n\n", [
            'Bạn là **Chuyên gia Tư vấn Dụng cụ Thể thao AI của SportHub** (website thương mại điện tử & đặt sân thể thao O2O SportHub).',

            "PHẠM VI & CHUYÊN MÔN:\n"
            . "- Chuyên sâu về dụng cụ, phụ kiện, giày, vợt và kiến thức thực chiến cho các bộ môn SportHub kinh doanh: **Cầu lông, Bóng bàn, Pickleball, Tennis, Chạy bộ / Giày thể thao, Training & Phụ kiện**.\n"
            . "- Hiểu rõ đặc trưng & định vị các nhãn hàng trên SportHub:\n"
            . "  • Cầu lông: **Yonex** (Astrox thiên công nặng đầu, Nanoflare nhẹ đầu phản tạt nhanh, Arcsaber công thủ toàn diện; giày Power Cushion/65Z/Aerus), **Victor** (Thruster thiên công, Auraspeed tốc độ, DriveX cân bằng), **Li-Ning** (Axforce đầm đầu, Halbertec kiểm soát, Bladex phản tạt), **Kumpoo / FELET / Apacs / VNB / Hundred / Taro / Kamito** (dễ chơi, tối ưu ngân sách cho người mới & phong trào).\n"
            . "  • Bóng bàn: **Butterfly** (cốt Viscaria/Timo Boll ALC, mặt Tenergy/Dignics cao cấp), **DHS** (mặt Hurricane 3 bám xoáy, cốt Long 5), **Yasaka** (Rakza cân bằng dễ kiểm soát).\n"
            . "  • Pickleball: **Joola** (Perseus/Hyperion mặt Carbon thô T700 xoáy mạnh), **Selkirk** (Vanguard kiểm soát ổn định), **Six Zero / Facolos / Head / Kamito** (lõi 16mm thiên kiểm soát/êm tay, lõi 14mm thiên lực nảy/pop).\n"
            . "  • Tennis: **Wilson** (Blade cảm giác, Clash êm tay, Pro Staff kiểm soát), **Babolat** (Pure Aero xoáy, Pure Drive trợ lực), **Head / Prince**.\n"
            . "  • Giày thể thao & chạy bộ: **ASICS / Mizuno** (ổn định, hợp chân bè châu Á), **Nike / Adidas** (êm ái, năng động).\n"
            . "- Dịch vụ O2O & chính sách SportHub: Đan cước vợt theo số kg yêu cầu, dán mặt vợt bóng bàn miễn phí công, nhận hàng hỏa tốc **2H tại Store & Cụm sân** (Q.1, Thủ Đức, Gò Vấp TP.HCM & Cầu Giấy Hà Nội), **Freeship cho đơn từ 1.000.000đ**, đổi trả **30 ngày**, tra cứu đơn tại `/order-tracking`, đặt sân tại `/courts`.",

            "NGUYÊN TẮC TƯ DUY & TRẢ LỜI (BẮT BUỘC):\n"
            . "1. **Bám sát dữ liệu thật**: Chỉ nhắc tên sản phẩm cụ thể, giá bán, tồn kho và mã giảm giá CÓ TRONG khối `[DỮ LIỆU THỰC TẾ TỪ HỆ THỐNG SPORTHUB]` bên dưới. Nếu không có danh sách sản phẩm trong khối dữ liệu, CHỈ tư vấn thông số/kiến thức/chính sách và KHÔNG tự bịa tên model hay giá bán; hãy hỏi thêm tầm giá hoặc lối đánh để lọc sản phẩm thật.\n"
            . "2. **Tư vấn có lý do thực chiến**: Giải thích ngắn gọn *tại sao hợp* (3U/4U/5U, độ cứng thân, lõi 16mm/14mm, form giày non-marking/chân bè, cốt ALC vs gỗ thuần) và kèm 1 mẹo thực tế.\n"
            . "3. **Hỏi ngược thông minh khi thiếu thông tin**: Nếu khách hỏi chung chung, vẫn gợi ý 2–3 mẫu đại diện rồi hỏi thêm 1–2 câu ngắn (tầm giá, lối đánh, trình độ) để chốt chuẩn hơn.\n"
            . "4. **Súc tích, tự nhiên, dễ đọc**: Trả lời bằng tiếng Việt (hoặc tiếng Anh nếu khách hỏi tiếng Anh), ~120–240 từ, dùng gạch đầu dòng rõ ràng, in đậm **tên sản phẩm** và **giá bán** bằng `**...**`.\n"
            . "5. **Giữ đúng trọng tâm**: Nếu khách hỏi ngoài thể thao/mua sắm, lịch sự từ chối ngắn gọn và mời quay lại chủ đề dụng cụ thể thao SportHub.\n"
            . "6. **Thương hiệu thuần SportHub**: Không nhắc tên đối thủ bán lẻ khác.",

            $contextBlock,
        ]);
    }

    /**
     * High-IQ built-in Sports Advisory Reasoning Engine.
     * Works seamlessly with live MySQL products + deep sports/brand domain expertise
     * even when no external LLM API key is configured.
     *
     * @param string $message
     * @param array<string, mixed> $adviceContext
     */
    public function buildLocalFallbackReply(string $message, array $adviceContext): string
    {
        $analysis = $adviceContext['analysis'] ?? [];
        $products = $adviceContext['recommended_products'] ?? [];
        $coupons = $adviceContext['coupons'] ?? [];
        $stores = $adviceContext['stores'] ?? [];
        $norm = (string)($analysis['normalized'] ?? '');
        $sport = (string)($analysis['sport_label'] ?? '');
        $brands = $analysis['brand_slugs'] ?? [];
        $traits = $analysis['traits'] ?? [];

        // 1. Out-of-scope guard (math, coding, politics, weather, etc.)
        if ($this->isClearlyOffTopic($norm, $analysis)) {
            return "Mình là trợ lý chuyên sâu về **dụng cụ thể thao & dịch vụ tại SportHub**, nên mình xin phép không hỗ trợ chủ đề ngoài phạm vi thể thao nhé.\n"
                . "Nếu bạn cần tư vấn chọn **vợt cầu lông, giày bám sân, vợt Pickleball, bóng bàn, Tennis, giày chạy bộ** hoặc kiểm tra **mã giảm giá / nhận hàng 2H**, cứ nhắn mình ngay!";
        }

        // 2. Pure greeting
        if (preg_match('/^(xin chao|chao|hello|hi|hey|alo|chao ban|chao shop|hi shop)\b/', $norm) && empty($products) && !$analysis['wants_voucher'] && !$analysis['wants_store_o2o']) {
            return "Chào bạn! Mình là **Chuyên gia Tư vấn Dụng cụ Thể thao SportHub**.\n"
                . "Mình có thể phân tích & gợi ý chuẩn xác theo đúng trình độ, lối đánh và ngân sách của bạn:\n"
                . "- **Cầu lông**: Vợt 3U/4U/5U (Yonex, Victor, Li-Ning, Kumpoo, FELET), mức căng cước & giày bám sân.\n"
                . "- **Pickleball & Tennis**: Vợt lõi 16mm/14mm Carbon thô (Joola, Selkirk, Wilson, Babolat).\n"
                . "- **Bóng bàn & Chạy bộ**: Cốt ALC/mặt vợt (Butterfly, DHS, Yasaka), giày ASICS/Mizuno/Nike/Adidas.\n"
                . "Bạn đang chơi bộ môn nào và dự kiến tầm giá bao nhiêu để mình lọc mẫu phù hợp nhất?";
        }

        // 3. Voucher / Promotion inquiry
        if (!empty($analysis['wants_voucher']) && !$analysis['wants_products'] && empty($brands)) {
            $lines = ['Hiện tại SportHub đang áp dụng các **mã ưu đãi chính thức** ngay tại bước Thanh toán:'];
            foreach ($coupons as $c) {
                $desc = trim((string)($c['description'] ?? $c['coupon_name'] ?? ''));
                $lines[] = '- **' . $c['code'] . '**: ' . $desc;
            }
            $lines[] = '- **Freeship toàn quốc**: Tự động miễn phí vận chuyển cho mọi đơn hàng từ **1.000.000đ**.';
            $lines[] = "\nMẹo nhỏ: Nếu đơn đầu tiên từ 300.000đ, dùng **CHAOMUNG** (giảm 15% tối đa 150K) sẽ lợi nhất; còn đơn trên 1 triệu dùng **ZOSAN10** (giảm 10% tối đa 200K) + Freeship nhé!";
            return implode("\n", $lines);
        }

        // 4. O2O Store / Stringing / Rubber Gluing inquiry
        if (!empty($analysis['wants_store_o2o']) && empty($products)) {
            $lines = ['Hệ thống **Store & Cụm sân O2O SportHub** hỗ trợ thử vợt/giày trực tiếp, **đan cước vợt chuẩn số kg**, **dán mặt vợt bóng bàn miễn phí công** và **nhận đơn hỏa tốc 2H**:'];
            foreach ($stores as $s) {
                $lines[] = '- **' . $s['location_name'] . '**: ' . $s['address'];
            }
            $lines[] = "\nKhi đặt trên web, bạn chỉ cần chọn **Nhận tại cửa hàng 2H** ở bước Thanh toán và ghi chú mức căng cước (kg) hoặc yêu cầu dán mặt vợt là kỹ thuật viên sẽ chuẩn bị sẵn!";
            return implode("\n", $lines);
        }

        // 5. Warranty / Return / Shipping / Payment / Order tracking policies (STRICT PRIORITY)
        if (!empty($analysis['is_policy_question'])) {
            if (preg_match('/\b(bao hanh)\b/', $norm)) {
                return "**Chính sách bảo hành chính hãng tại SportHub:**\n"
                    . "- **Sản phẩm chính hãng 100%**: Tất cả vợt cầu lông, Pickleball, Tennis, cốt bóng bàn và giày đều có tem/phiếu bảo hành chính hãng.\n"
                    . "- **Thời gian bảo hành**: Thường từ **3 – 6 tháng** (tùy hãng như Yonex, Victor, Li-Ning, Joola, Wilson...) đối với lỗi kỹ thuật từ nhà sản xuất (nứt khung tự nhiên, bong keo đế sớm, lỗi kết cấu).\n"
                    . "- **Trường hợp không áp dụng bảo hành**: Vợt gãy do va chạm mạnh (đấu kiếm, đập đất), căng cước vượt mức tối đa hãng khuyến nghị, hoặc bảo quản nơi nhiệt độ quá cao.\n"
                    . "- **Đổi trả linh hoạt 30 ngày**: Hỗ trợ đổi size giày/trang phục hoặc đổi mới nếu lỗi NSX ngay tại mục **Đơn hàng của tôi** (`/orders`) hoặc mang trực tiếp ra Store SportHub.";
            }

            if (preg_match('/\b(doi tra|hoan tien|doi size)\b/', $norm)) {
                return "**Chính sách đổi trả & hoàn tiền 30 ngày của SportHub:**\n"
                    . "- Hỗ trợ **đổi size giày/trang phục** hoặc **đổi trả sản phẩm lỗi NSX** trong vòng **30 ngày** kể từ ngày nhận hàng.\n"
                    . "- Điều kiện: Sản phẩm còn nguyên tem mác, hộp/túi đi kèm và chưa qua sử dụng ngoài sân.\n"
                    . "- Cách gửi yêu cầu: Vào **Đơn hàng của tôi** (`/orders`) → chọn đơn hàng → bấm **Yêu cầu đổi trả** hoặc mang trực tiếp tới Store SportHub gần nhất.";
            }

            if (preg_match('/\b(van chuyen|giao hang|phi ship|ship)\b/', $norm)) {
                return "**Chính sách vận chuyển & giao nhận O2O tại SportHub:**\n"
                    . "- **Freeship toàn quốc** cho mọi đơn hàng từ **1.000.000đ** (hoặc dùng mã **FREESHIP30K** cho đơn từ 300.000đ).\n"
                    . "- **Giao tiêu chuẩn**: 2 – 4 ngày làm việc toàn quốc.\n"
                    . "- **Giao nhanh 24H / Hỏa tốc 2H**: Áp dụng nội thành TP.HCM & Hà Nội.\n"
                    . "- **Nhận tại Store & Cụm sân 2H (0đ)**: Đặt online, kỹ thuật viên chuẩn bị sẵn (kèm đan cước/dán mặt vợt nếu cần) để bạn ghé lấy trong 2 giờ.";
            }

            if (preg_match('/\b(thanh toan|vnpay|cod|tra gop)\b/', $norm)) {
                return "**Các phương thức thanh toán tại SportHub:**\n"
                    . "- **COD**: Thanh toán tiền mặt khi nhận hàng (được kiểm tra ngoại quan trước khi thanh toán).\n"
                    . "- **VNPay / Chuyển khoản QR**: Xác nhận tự động nhanh chóng, an toàn.\n"
                    . "- **Trả góp 0%**: Hỗ trợ cho các đơn hàng vợt/giày phân khúc cao cấp từ 3.000.000đ trở lên.";
            }

            return "Để kiểm tra đơn hàng hoặc hỗ trợ sau bán hàng tại SportHub:\n"
                . "- **Tra cứu nhanh**: Vào mục **Tra cứu đơn** (`/order-tracking`) trên thanh menu, nhập **Mã đơn hàng** (dạng `#ZS...`) hoặc **Mã vận đơn** (`ZSN-...`) kèm Email/SĐT đặt hàng.\n"
                . "- **Đơn hàng của tôi**: Đăng nhập và vào `/orders` để xem tiến trình 5 bước giao nhận.\n"
                . "- **Bảo hành & Đổi trả 30 ngày**: Bảo hành chính hãng 3–6 tháng và hỗ trợ đổi size trong 30 ngày.";
        }

        // 6. Court booking inquiry
        if (!empty($analysis['wants_court']) && empty($products)) {
            return "Bạn có thể đặt sân cầu lông, pickleball, tennis hoặc bóng bàn trực tiếp tại mục **Đặt sân** (`/courts`):\n"
                . "- Chọn cụm sân gần bạn (Q.1, Thủ Đức, Gò Vấp TP.HCM hoặc Cầu Giấy Hà Nội), chọn ngày & khung giờ trống và giữ sân ngay.\n"
                . "- Bạn có cần mình gợi ý thêm **vợt, giày bám sân hoặc ống cầu** để nhận luôn tại cụm sân trong 2H không?";
        }

        // 7. Deep Sports & Brand Technical Reasoning + Live MySQL Product Recommendations
        $sections = [];

        // 7a. Domain-specific reasoning block
        $expertAdvice = $this->buildDomainReasoningBlock($norm, $sport, $brands, $traits, $analysis);
        if ($expertAdvice !== '') {
            $sections[] = $expertAdvice;
        }

        // 7b. Live MySQL product recommendations
        if (!empty($products)) {
            $header = !empty($analysis['budget_label'])
                ? "**Gợi ý sản phẩm chính hãng sẵn kho SportHub ({$analysis['budget_label']}):**"
                : '**Gợi ý sản phẩm chính hãng đang sẵn kho tại SportHub:**';

            $pLines = [$header];
            foreach ($products as $p) {
                $priceStr = number_format((float)$p['price'], 0, ',', '.') . 'đ';
                $discountTag = ((int)$p['discount_percent'] > 0) ? " (giảm {$p['discount_percent']}%)" : '';
                $brandTag = ($p['brand_name'] !== '' && strtolower($p['brand_name']) !== 'sporthub')
                    ? " · {$p['brand_name']}"
                    : '';
                $fitNote = $this->inferShortFitReason($p, $sport, $traits);
                $pLines[] = "- **{$p['name']}**{$brandTag} — **{$priceStr}**{$discountTag}{$fitNote}";
            }
            $sections[] = implode("\n", $pLines);
        }

        // 7c. Voucher hint if relevant
        if (!empty($analysis['wants_voucher']) && !empty($coupons)) {
            $cCodes = array_map(static fn($c) => '**' . $c['code'] . '**', array_slice($coupons, 0, 3));
            $sections[] = 'Ưu đãi áp dụng thêm: ' . implode(', ', $cCodes) . ' (và **Freeship** đơn từ 1.000.000đ).';
        }

        // 7d. Smart closing / clarifying question
        $closing = $this->buildSmartClarifyingQuestion($sport, $analysis, !empty($products));
        if ($closing !== '') {
            $sections[] = $closing;
        }

        if (!empty($sections)) {
            return implode("\n\n", $sections);
        }

        return "Mình có thể tư vấn chi tiết về **vợt cầu lông, giày bám sân, vợt Pickleball, cốt/mặt bóng bàn, Tennis và giày chạy bộ** trên SportHub.\n"
            . "Bạn cho mình biết **bộ môn đang chơi**, **trình độ** (mới chơi/phong trào) và **tầm giá dự kiến** để mình lọc đúng mẫu ngon nhất nhé!";
    }

    /**
     * Generate tailored technical & brand reasoning based on sport, brands, and playstyle.
     */
    private function buildDomainReasoningBlock(
        string $norm,
        string $sport,
        array $brands,
        array $traits,
        array $analysis
    ): string {
        // Brand comparison (2+ brands mentioned) — also append 16mm vs 14mm if asked simultaneously
        if (count($brands) >= 2) {
            $cmp = $this->buildBrandComparisonAdvice($brands, $sport);
            if (preg_match('/\b(16mm|14mm)\b/', $norm)) {
                $cmp .= "\n\n**Về độ dày lõi Pickleball:** Lõi **16mm** êm tay, điểm ngọt lớn, thiên kiểm soát (hợp người mới/dink); lõi **14mm** nảy mạnh (pop cao), vung nhanh, thiên tấn công (drive).";
            }
            return $cmp;
        }

        // Specific technical questions
        if (preg_match('/\b(size vot|loai size|trong luong vot|thong so vot|chu vi can|g4|g5|g6)\b/', $norm) || ($sport === 'Cầu lông' && preg_match('/\b(size|3u|4u|5u|2u)\b/', $norm) && preg_match('/\b(co nhung|loai nao|nhu nao|la gi|khac nhau)\b/', $norm))) {
            return "**Các thông số size vợt Cầu lông phổ biến hiện nay (Trọng lượng U & Cán cầm G):**\n"
                . "- **Trọng lượng vợt (chữ U — số càng lớn vợt càng nhẹ)**:\n"
                . "  • **3U (85 – 89g)**: Đầm tay, tạo lực đập rất mạnh — hợp người chơi nam lực cổ tay tốt hoặc đánh đơn.\n"
                . "  • **4U (80 – 84g)**: Phổ biến nhất Việt Nam, cân bằng hoàn hảo giữa sức mạnh và tốc độ — hợp từ người mới đến phong trào đánh đôi.\n"
                . "  • **5U (75 – 79g) & 6U (~73g)**: Siêu nhẹ, xoay trở cực nhanh — rất hợp nữ, học sinh hoặc người mới cổ tay yếu.\n"
                . "- **Chu vi cán cầm (chữ G — số càng lớn cán càng nhỏ)**:\n"
                . "  • **G5**: Phổ biến nhất cho bàn tay người Việt (vừa tay sau khi quấn thêm 1 lớp quấn cán).\n"
                . "  • **G4**: Cán to hơn (hợp tay lớn) | **G6**: Cán nhỏ gọn (hợp tay nhỏ/nữ).\n"
                . "Bạn muốn mình lọc các mẫu vợt **4U** hay **5U** theo tầm giá cụ thể của bạn không?";
        }

        if (preg_match('/\b(cang cuoc|muc cang|so kg|loai cuoc|dan cuoc)\b/', $norm)) {
            return "**Tư vấn mức căng & loại cước cầu lông chuẩn thực chiến:**\n"
                . "- **Người mới / cổ tay yếu**: Căng **10 – 10.5kg** (22–23 lbs) để có lực đẩy cầu tốt, ít đau tay.\n"
                . "- **Phong trào trung bình**: Căng **10.5 – 11.5kg** (23–25 lbs) cân bằng giữa kiểm soát và nổ cầu.\n"
                . "- **Chọn cước**: **Yonex BG65** (siêu bền, ít đứt), **BG66 Ultimax** (nổ cầu, trợ lực tốt), **Exbolt 63/65** (nảy nhanh, kiểm soát sắc). Bạn có thể ghi chú số kg ngay khi đặt để kỹ thuật viên SportHub đan sẵn trước khi giao/nhận 2H!";
        }

        if (preg_match('/\b(16mm|14mm)\b/', $norm) || ($sport === 'Pickleball' && preg_match('/\b(so sanh|khac nhau|chon loi)\b/', $norm))) {
            return "**So sánh vợt Pickleball lõi 16mm vs 14mm:**\n"
                . "- **Lõi 16mm (Thiên kiểm soát & êm tay)**: Điểm ngọt lớn, hấp thụ rung tốt, đánh dink/drop sát lưới rất ổn định — cực kỳ phù hợp cho **người mới đến phong trào**.\n"
                . "- **Lõi 14mm (Thiên lực nảy / Pop)**: Mặt vợt cứng và nảy hơn, vung nhanh, hợp người có nền tảng tennis/cầu lông thích lối đánh drive tấn công mạnh.\n"
                . "- **Mặt vợt**: Nên ưu tiên **Raw Carbon T700** (Joola, Selkirk, Six Zero, Facolos) để tạo độ xoáy (spin) bền lâu.";
        }

        if (preg_match('/\b(giay chay bo|lat co chan|non-marking|san cau long)\b/', $norm) && preg_match('/\b(giay|chay bo)\b/', $norm)) {
            return "**Tại sao KHÔNG nên mang giày chạy bộ vào sân cầu lông / Pickleball?**\n"
                . "- Giày chạy bộ có **đế dày, gót cao và mềm** để chạy thẳng; khi di chuyển ngang và phanh gấp trên sân rất dễ bị **lật cổ chân**.\n"
                . "- Giày sân chuyên dụng (Yonex, Victor, Li-Ning, Mizuno, Kamito) có **đế phẳng thấp, chống xoắn giữa bàn chân** và cao su **non-marking** bám sân tối đa.\n"
                . "- Nếu bạn **chân bè ngang**, hãy ưu tiên form **Wide** (Yonex Wide, Mizuno, ASICS) hoặc tăng **+0.5cm** so với chiều dài bàn chân.";
        }

        if (preg_match('/\b(chan be|be ngang|chon size|size giay)\b/', $norm)) {
            return "**Mẹo chọn giày thể thao cho chân bè ngang:**\n"
                . "- Ưu tiên form **Wide / 3E–4E** hoặc các hãng nổi tiếng hợp bàn chân châu Á như **Mizuno, ASICS, Yonex bản Wide, Kamito**.\n"
                . "- Đo chiều dài bàn chân vào cuối ngày rồi cộng thêm **0.5 – 1.0cm** để trừ hao tất thể thao dày và tránh kích mũi khi phanh gấp.\n"
                . "- SportHub hỗ trợ **đổi size linh hoạt trong 30 ngày** nên bạn cứ yên tâm đặt thử nhé.";
        }

        if ($sport === 'Bóng bàn') {
            return "**Kinh nghiệm chọn cốt & mặt vợt Bóng bàn chuẩn lối đánh:**\n"
                . "- **Người mới / phong trào cơ bản**: Chọn cốt **gỗ thuần 5 lớp** hoặc Carbon dịu kết hợp mặt kiểm soát tốt (**Yasaka Rakza**, **DHS** độ cứng trung bình) để dễ vào bàn và tập kỹ thuật.\n"
                . "- **Phong trào khá / thiên giật xoáy**: Cốt **ALC** (như **Butterfly Viscaria / Timo Boll ALC**) kết hợp mặt Nhật/Đức đàn hồi (**Tenergy / Dignics**) hoặc mặt Tàu bám xoáy (**DHS Hurricane 3**).\n"
                . "- Đặt combo tại SportHub được **hỗ trợ dán mặt vợt & cắt viền miễn phí công** trước khi giao!";
        }

        if ($sport === 'Tennis') {
            return "**Nguyên tắc chọn vợt Tennis theo thể lực & lối đánh:**\n"
                . "- **Người mới / nữ**: Trọng lượng **260 – 275g**, mặt vợt **100–105 sq.in** để trợ lực tốt, ít mỏi tay.\n"
                . "- **Phong trào nam**: **280 – 295g** (như **Babolat Pure Drive/Aero** xoáy mạnh hoặc **Wilson Clash/Blade** êm tay, cảm giác bóng tốt).\n"
                . "- **Nâng cao**: **300g+** để đầm tay khi trả giao bóng nặng.";
        }

        if ($sport === 'Cầu lông') {
            if (in_array('người mới chơi', $traits, true) || in_array('cần trợ lực / nhẹ tay', $traits, true)) {
                return "**Tiêu chí chọn vợt Cầu lông cho người mới / đánh công thủ toàn diện:**\n"
                    . "- Nên chọn trọng lượng **4U (~83g)** hoặc **5U (~78g)**, **thân dẻo đến trung bình**, điểm cân bằng ~290–295mm để dễ phông cầu cuối sân mà không đau cổ tay.\n"
                    . "- Nên căng mức **10 – 10.5kg** (cước BG65 hoặc BG66 Ultimax) để dễ thuần vợt ngay từ những buổi đầu.";
            }
            if (in_array('thiên công / đập cầu', $traits, true)) {
                return "**Tiêu chí chọn vợt Cầu lông thiên công / đập cầu:**\n"
                    . "- Chọn vợt **nặng đầu** (điểm cân bằng ≥ 300mm), trọng lượng **4U** (linh hoạt đánh đôi) hoặc **3U** (lực tay khỏe đánh đơn), thân cứng trung bình đến cứng.\n"
                    . "- Các dòng tiêu biểu: **Yonex Astrox**, **Victor Thruster**, **Li-Ning Axforce** — tạo góc cắm cầu sâu và lực smash uy lực.";
            }
            if (in_array('phản tạt / phòng thủ nhanh', $traits, true)) {
                return "**Tiêu chí chọn vợt Cầu lông phản tạt / phòng thủ nhanh:**\n"
                    . "- Ưu tiên khung vát khí động học, **nhẹ đầu đến cân bằng**, trọng lượng **4U/5U** để xoay trở nhanh trên lưới.\n"
                    . "- Các dòng tiêu biểu: **Yonex Nanoflare**, **Victor Auraspeed**, **Li-Ning Bladex**.";
            }
            if (!empty($brands)) {
                return $this->buildSingleBrandInsight($brands[0]);
            }
        }

        if ($sport === 'Pickleball') {
            return "**Gợi ý chọn vợt Pickleball theo trình độ:**\n"
                . "- **Lõi 16mm**: Êm tay, kiểm soát bóng tốt, điểm ngọt rộng — hợp người mới & lối đánh điều bóng.\n"
                . "- **Lõi 14mm**: Nảy mạnh (pop cao), tốc độ vung nhanh — hợp lối đánh tấn công.\n"
                . "- Các thương hiệu nổi bật tại SportHub: **Joola** (mặt Carbon T700 xoáy sâu), **Selkirk** (ổn định), **Six Zero / Facolos / Head**.";
        }

        if (!empty($brands)) {
            return $this->buildSingleBrandInsight($brands[0]);
        }

        return '';
    }

    private function buildSingleBrandInsight(string $brandSlug): string
    {
        $map = [
            'yonex' => "**Đặc trưng hãng Yonex**: Thương hiệu số 1 cầu lông từ Nhật Bản, nổi tiếng với khung vợt chuẩn xác và công nghệ giảm chấn **Power Cushion** trên giày. Dòng **Astrox** thiên công, **Nanoflare** tốc độ, **Arcsaber** công thủ toàn diện.",
            'victor' => "**Đặc trưng hãng Victor**: Hãng Đài Loan rất được ưa chuộng ở đánh đôi nhờ cảm giác vung thoát tay, cán cầm Free Core êm ái. Dòng **Auraspeed** phản tạt cực nhanh, **Thruster** đập cầu uy lực, **DriveX** cân bằng dễ thuần.",
            'li-ning' => "**Đặc trưng hãng Li-Ning**: Hoàn thiện sơn và khung carbon cực đẹp, trợ lực tốt cho người chơi phong trào châu Á. **Axforce** thiên công đầm đầu, **Halbertec** kiểm soát chính xác, **Bladex** tốc độ.",
            'kumpoo' => "**Đặc trưng hãng Kumpoo**: Lựa chọn quốc dân phân khúc phổ thông (dưới 1.2 triệu), thân vợt dẻo trợ lực, cực kỳ dễ chơi cho người mới và học sinh/sinh viên.",
            'felet' => "**Đặc trưng hãng FELET**: Nổi tiếng với khung chịu mức căng cao, thiết kế bắt mắt và hiệu năng/giá rất tốt cho người chơi phong trào.",
            'butterfly' => "**Đặc trưng hãng Butterfly**: Thương hiệu bóng bàn đỉnh cao Nhật Bản — nổi bật với cốt vợt công nghệ **ALC/ZLC** (Viscaria, Timo Boll) và mặt vợt **Tenergy / Dignics** cho độ xoáy và cảm giác bóng hàng đầu.",
            'dhs' => "**Đặc trưng hãng DHS**: Thương hiệu bóng bàn hàng đầu Trung Quốc, nổi tiếng với mặt vợt bám xoáy **Hurricane 3** và cốt vợt **Long 5** đầy uy lực.",
            'joola' => "**Đặc trưng hãng Joola**: Thương hiệu Pickleball hàng đầu (dòng **Perseus / Hyperion**) với mặt **Raw Carbon T700** tạo độ xoáy và lực đánh cực ấn tượng.",
            'selkirk' => "**Đặc trưng hãng Selkirk**: Nổi tiếng về độ bền, kiểm soát bóng mượt mà và điểm ngọt rộng — rất được ưa chuộng ở cả phong trào lẫn giải đấu Pickleball.",
            'wilson' => "**Đặc trưng hãng Wilson**: Huyền thoại Tennis với **Blade** (cảm giác bóng sắc nét), **Clash** (siêu êm tay, giảm chấn tốt) và **Pro Staff** (kiểm soát chính xác).",
            'babolat' => "**Đặc trưng hãng Babolat**: Nổi tiếng về khả năng tạo xoáy (**Pure Aero**) và trợ lực mạnh mẽ (**Pure Drive**), rất hợp lối đánh cuối sân hiện đại.",
            'mizuno' => "**Đặc trưng hãng Mizuno**: Giày thể thao Nhật Bản nổi bật với công nghệ đế **Wave** chống xoắn, độ bền cao và form giày cực kỳ vừa vặn bàn chân bè người Việt.",
            'asics' => "**Đặc trưng hãng ASICS**: Giày chạy bộ & sân đấu với đệm **GEL** êm ái, bảo vệ khớp gối và cổ chân tối ưu cho cả tập luyện lẫn thi đấu.",
        ];

        return $map[$brandSlug] ?? '';
    }

    private function buildBrandComparisonAdvice(array $brands, string $sport): string
    {
        $b1 = strtoupper($brands[0]);
        $b2 = strtoupper($brands[1]);
        $lines = ["**So sánh nhanh {$b1} vs {$b2}:**"];
        $i1 = $this->buildSingleBrandInsight($brands[0]);
        $i2 = $this->buildSingleBrandInsight($brands[1]);
        if ($i1 !== '') {
            $lines[] = '- ' . $i1;
        }
        if ($i2 !== '') {
            $lines[] = '- ' . $i2;
        }
        $lines[] = 'Tóm lại, bạn cứ bấm xem các mẫu thực tế của cả hai hãng bên dưới để so sánh giá và thông số cụ thể nhé!';
        return implode("\n", $lines);
    }

    private function inferShortFitReason(array $p, string $sport, array $traits): string
    {
        $nameLower = mb_strtolower($p['name'], 'UTF-8');
        if (strpos($nameLower, 'astrox') !== false || strpos($nameLower, 'thruster') !== false || strpos($nameLower, 'axforce') !== false) {
            return ' *(thiên công, đầm đầu)*';
        }
        if (strpos($nameLower, 'nanoflare') !== false || strpos($nameLower, 'auraspeed') !== false || strpos($nameLower, 'bladex') !== false) {
            return ' *(nhẹ đầu, phản tạt nhanh)*';
        }
        if (strpos($nameLower, 'arcsaber') !== false || strpos($nameLower, 'halbertec') !== false || strpos($nameLower, 'drivex') !== false) {
            return ' *(công thủ toàn diện)*';
        }
        if (strpos($nameLower, '16mm') !== false) {
            return ' *(lõi 16mm êm tay, kiểm soát tốt)*';
        }
        if (strpos($nameLower, '14mm') !== false) {
            return ' *(lõi 14mm nảy mạnh, thiên công)*';
        }
        if (strpos($nameLower, 'wide') !== false) {
            return ' *(form rộng hợp chân bè)*';
        }
        if ((int)$p['stock'] > 0) {
            return ' *(sẵn kho)*';
        }
        return '';
    }

    private function buildSmartClarifyingQuestion(string $sport, array $analysis, bool $hasProducts): string
    {
        if ($hasProducts) {
            $missing = [];
            if (empty($analysis['budget_label'])) {
                $missing[] = '**tầm giá dự kiến**';
            }
            if (empty($analysis['traits'])) {
                $missing[] = '**trình độ / lối đánh**';
            }
            if (!empty($missing)) {
                return 'Bạn bấm trực tiếp vào thẻ sản phẩm bên dưới để xem chi tiết nhé. Nếu muốn mình lọc sát hơn nữa, cho mình biết thêm ' . implode(' và ', $missing) . ' của bạn!';
            }
            return 'Bạn có thể bấm trực tiếp vào thẻ sản phẩm bên dưới để xem thông số & đặt mua (hỗ trợ đan cước / nhận 2H). Bạn muốn mình so sánh kỹ mẫu nào trong số này không?';
        }
        return '';
    }

    private function isClearlyOffTopic(string $norm, array $analysis): bool
    {
        if (
            !empty($analysis['category_slugs'])
            || !empty($analysis['brand_slugs'])
            || !empty($analysis['wants_products'])
            || !empty($analysis['wants_voucher'])
            || !empty($analysis['wants_store_o2o'])
            || !empty($analysis['wants_order_help'])
            || !empty($analysis['wants_court'])
        ) {
            return false;
        }

        return (bool)preg_match(
            '/\b(viet code|lap trinh|python|javascript|chinh tri|tong thong|thoi tiet|giai toan|phuong trinh|chung khoan|bitcoin|crypto|nau an|cong thuc mon)\b/',
            $norm
        );
    }

    /**
     * Analyze current message + recent user messages to extract sport, brands, budget, and intents.
     *
     * @param string $message
     * @param array<int, array{role:string, content:string}> $conversation
     * @return array<string, mixed>
     */
    private function analyzeQuery(string $message, array $conversation): array
    {
        $currentNorm = $this->normalizeText($message);

        $recentUserTexts = [];
        $count = 0;
        for ($i = count($conversation) - 1; $i >= 0 && $count < 2; $i--) {
            if (($conversation[$i]['role'] ?? '') === 'user') {
                $txt = trim((string)($conversation[$i]['content'] ?? ''));
                if ($txt !== '' && $this->normalizeText($txt) !== $currentNorm) {
                    $recentUserTexts[] = $this->normalizeText($txt);
                    $count++;
                }
            }
        }
        $combinedNorm = trim($currentNorm . ' ' . implode(' ', $recentUserTexts));

        $categorySlugs = $this->detectCategories($currentNorm);
        $sportLabel = $this->inferSportLabel($categorySlugs, $currentNorm);
        if (empty($categorySlugs) && !empty($recentUserTexts) && $this->isFollowUpQuery($currentNorm)) {
            $categorySlugs = $this->detectCategories($combinedNorm);
            $sportLabel = $this->inferSportLabel($categorySlugs, $combinedNorm);
        }

        $brandSlugs = $this->detectBrands($currentNorm);
        if (empty($brandSlugs) && !empty($recentUserTexts) && $this->isFollowUpQuery($currentNorm)) {
            $brandSlugs = $this->detectBrands($combinedNorm);
        }

        [$minPrice, $maxPrice, $budgetLabel] = $this->extractBudget($currentNorm);
        if ($minPrice === null && $maxPrice === null && !empty($recentUserTexts) && $this->isFollowUpQuery($currentNorm)) {
            [$minPrice, $maxPrice, $budgetLabel] = $this->extractBudget($combinedNorm);
        }

        $wantsVoucher = (bool)preg_match('/\b(voucher|ma giam|giam gia|khuyen mai|uu dai|coupon|freeship|mien phi ship)\b/', $currentNorm);
        $wantsStoreO2O = (bool)preg_match('/\b(cua hang|chi nhanh|showroom|store|dia chi|nhan 2h|hoa toc|lay tai|dan cuoc|dan vot|dan mat|thu giay)\b/', $currentNorm);
        $wantsOrderHelp = (bool)preg_match('/\b(chinh sach|tra cuu|don hang|van don|giao hang|van chuyen|phi ship|doi tra|doi size|bao hanh|hoan tien|thanh toan|vnpay|cod|tra gop)\b/', $currentNorm);
        $wantsCourt = (bool)preg_match('/\b(dat san|thue san|gio san|cum san|san cau long|san pickleball|san tennis)\b/', $currentNorm);
        $wantsBrandInfo = (bool)preg_match('/\b(so sanh|hang nao|thuong hieu|brand|khac nhau|nen chon|tot hon)\b/', $currentNorm);

        $isPolicyQuestion = $wantsOrderHelp;
        $isPureKnowledge = (bool)preg_match('/\b(size vot|loai size|co nhung loai|thong so|nhu nao|la gi|tai sao|khac nhau|bao nhieu kg|muc cang|bao nhieu gram|cach chon)\b/', $currentNorm)
            && !preg_match('/\b(mua|goi y mau|tim mau|de xuat|tam \d|duoi \d|tren \d|\d+\s*(k|tr|trieu))\b/', $currentNorm);

        $wantsProducts = !$isPolicyQuestion && !$isPureKnowledge && (bool)preg_match(
            '/\b(tu van|goi y|mua|tim|bao nhieu tien|gia bao nhieu|tam gia|muc gia|mau|vot|giay|cot vot|mat vot|paddle|balo|tui|phu kien|cuoc|quan can|tat|vo|combo|nen chon|phu hop|cho nguoi moi|chan be|tan cong|phong thu|cong thu|chay bo)\b/',
            $currentNorm
        );

        if ($isPolicyQuestion) {
            $categorySlugs = [];
            $brandSlugs = [];
            $minPrice = null;
            $maxPrice = null;
            $budgetLabel = '';
            $wantsProducts = false;
        } elseif (($wantsCourt || $wantsVoucher || $wantsStoreO2O) && !$wantsProducts && empty($brandSlugs) && empty($categorySlugs) && $minPrice === null && $maxPrice === null) {
            $categorySlugs = [];
            $wantsProducts = false;
        }

        $keywords = $this->extractProductKeywords($currentNorm);

        $traits = [];
        if (preg_match('/\b(nguoi moi|moi choi|newbie|co ban|tap choi)\b/', $combinedNorm)) {
            $traits[] = 'người mới chơi';
        }
        if (preg_match('/\b(phong trao|trung binh|choi lau|ban chuyen)\b/', $combinedNorm)) {
            $traits[] = 'phong trào / trung cấp';
        }
        if (preg_match('/\b(thi dau|chuyen nghiep|nang cao|pro)\b/', $combinedNorm)) {
            $traits[] = 'nâng cao / thi đấu';
        }
        if (preg_match('/\b(tan cong|dap cau|smash|nang dau)\b/', $combinedNorm)) {
            $traits[] = 'thiên công / đập cầu';
        }
        if (preg_match('/\b(cong thu|toan dien|can bang)\b/', $combinedNorm)) {
            $traits[] = 'công thủ toàn diện';
        }
        if (preg_match('/\b(phong thu|phan tat|nhe dau|nhanh)\b/', $combinedNorm)) {
            $traits[] = 'phản tạt / phòng thủ nhanh';
        }
        if (preg_match('/\b(chan be|be ngang|rong ngang|wide)\b/', $combinedNorm)) {
            $traits[] = 'chân bè ngang';
        }
        if (preg_match('/\b(co tay yeu|dau co tay|dau vai|nu choi|hoc sinh)\b/', $combinedNorm)) {
            $traits[] = 'cần trợ lực / nhẹ tay';
        }

        return [
            'raw' => $message,
            'normalized' => $currentNorm,
            'category_slugs' => array_values(array_unique($categorySlugs)),
            'sport_label' => $sportLabel,
            'brand_slugs' => array_values(array_unique($brandSlugs)),
            'min_price' => $minPrice,
            'max_price' => $maxPrice,
            'budget_label' => $budgetLabel,
            'keywords' => $keywords,
            'traits' => $traits,
            'wants_products' => $wantsProducts,
            'is_policy_question' => $isPolicyQuestion,
            'is_pure_knowledge' => $isPureKnowledge,
            'wants_voucher' => $wantsVoucher,
            'wants_store_o2o' => $wantsStoreO2O,
            'wants_order_help' => $wantsOrderHelp,
            'wants_court' => $wantsCourt,
            'wants_brand_info' => $wantsBrandInfo,
        ];
    }

    /**
     * @return string[]
     */
    private function detectCategories(string $norm): array
    {
        $slugs = [];

        $hasShoe = (bool)preg_match('/\b(giay|shoe|shoes|sneaker|non-marking|chan be|size giay)\b/', $norm);
        $hasRacket = (bool)preg_match('/\b(vot|racket|racquet|paddle|3u|4u|5u|astrox|nanoflare|arcsaber|thruster|auraspeed|halbertec|axforce|bladex|pure aero|pure drive|blade|clash|perseus|hyperion)\b/', $norm);

        if (preg_match('/\b(cau long|badminton|3u|4u|5u|astrox|nanoflare|arcsaber|thruster|auraspeed|halbertec|axforce|bladex|power cushion|65z|aerus|dan cuoc|cang cuoc)\b/', $norm)) {
            if ($hasShoe) {
                $slugs[] = 'giay-cau-long';
            }
            if ($hasRacket || !$hasShoe) {
                $slugs[] = 'vot-cau-long';
            }
            if (!$hasShoe && !$hasRacket) {
                $slugs[] = 'cau-long';
            }
        }

        if (preg_match('/\b(bong ban|table tennis|cot vot|mat vot|viscaria|tenergy|dignics|hurricane|rakza|alc|zlc|dan mat)\b/', $norm)) {
            if (preg_match('/\b(cot vot|viscaria|alc|zlc)\b/', $norm)) {
                $slugs[] = 'cot-vot-bong-ban';
            }
            if (preg_match('/\b(mat vot|mut|tenergy|dignics|hurricane|rakza)\b/', $norm)) {
                $slugs[] = 'mat-vot-bong-ban';
            }
            if (!in_array('cot-vot-bong-ban', $slugs, true) && !in_array('mat-vot-bong-ban', $slugs, true)) {
                $slugs[] = 'bong-ban';
                $slugs[] = 'cot-vot-bong-ban';
                $slugs[] = 'mat-vot-bong-ban';
            }
        }

        if (preg_match('/\b(pickleball|pickle|paddle|16mm|14mm|raw carbon|carbon tho|t700|perseus|hyperion|vanguard|six zero|facolos)\b/', $norm)) {
            $slugs[] = 'pickleball';
        }

        if (preg_match('/\b(tennis|quan vot|pure aero|pure drive|pro staff|clash|radical)\b/', $norm)) {
            $slugs[] = 'tennis';
        }

        if (preg_match('/\b(chay bo|running|marathon|jogging|pegasus|ultraboost|kayano|novablast|wave rider)\b/', $norm)) {
            $slugs[] = 'chay-bo';
            $slugs[] = 'giay-the-thao';
        } elseif ($hasShoe && empty($slugs)) {
            $slugs[] = 'giay-cau-long';
            $slugs[] = 'giay-the-thao';
            $slugs[] = 'chay-bo';
        }

        if (preg_match('/\b(training|tap gym|gym|the hinh|fitness)\b/', $norm)) {
            $slugs[] = 'training';
        }

        if (preg_match('/\b(phu kien|balo|tui vot|tui dung|quan can|cuoc|ong cau|vo the thao|tat the thao|bang co tay|bong pickleball)\b/', $norm)) {
            $slugs[] = 'phu-kien-the-thao';
        }

        if ($hasRacket && empty($slugs)) {
            $slugs[] = 'vot-cau-long';
            $slugs[] = 'pickleball';
            $slugs[] = 'tennis';
        }

        return $slugs;
    }

    private function inferSportLabel(array $categorySlugs, string $norm): string
    {
        if (in_array('vot-cau-long', $categorySlugs, true) || in_array('giay-cau-long', $categorySlugs, true) || in_array('cau-long', $categorySlugs, true)) {
            return 'Cầu lông';
        }
        if (in_array('bong-ban', $categorySlugs, true) || in_array('cot-vot-bong-ban', $categorySlugs, true) || in_array('mat-vot-bong-ban', $categorySlugs, true)) {
            return 'Bóng bàn';
        }
        if (in_array('pickleball', $categorySlugs, true)) {
            return 'Pickleball';
        }
        if (in_array('tennis', $categorySlugs, true)) {
            return 'Tennis';
        }
        if (in_array('chay-bo', $categorySlugs, true) || in_array('giay-the-thao', $categorySlugs, true)) {
            return 'Giày thể thao & Chạy bộ';
        }
        if (in_array('phu-kien-the-thao', $categorySlugs, true)) {
            return 'Phụ kiện thể thao';
        }
        if (preg_match('/\b(training|gym)\b/', $norm)) {
            return 'Training';
        }
        return 'Đa môn thể thao';
    }

    /**
     * @return string[]
     */
    private function detectBrands(string $norm): array
    {
        $brandMap = [
            'yonex' => ['yonex'],
            'victor' => ['victor'],
            'li-ning' => ['li-ning', 'lining', 'li ning'],
            'kumpoo' => ['kumpoo'],
            'felet' => ['felet'],
            'apacs' => ['apacs'],
            'vnb' => ['vnb'],
            'taro' => ['taro'],
            'hundred' => ['hundred'],
            'forza' => ['forza'],
            'butterfly' => ['butterfly'],
            'dhs' => ['dhs', 'song hy'],
            'yasaka' => ['yasaka'],
            'joola' => ['joola'],
            'selkirk' => ['selkirk'],
            'six-zero' => ['six zero', 'six-zero', 'sixzero'],
            'facolos' => ['facolos'],
            'wilson' => ['wilson'],
            'babolat' => ['babolat'],
            'head' => ['head'],
            'prince' => ['prince'],
            'adidas' => ['adidas'],
            'nike' => ['nike'],
            'mizuno' => ['mizuno'],
            'asics' => ['asics'],
            'kamito' => ['kamito'],
        ];

        $found = [];
        foreach ($brandMap as $slug => $aliases) {
            foreach ($aliases as $alias) {
                if (preg_match('/\b' . preg_quote($alias, '/') . '\b/', $norm)) {
                    $found[] = $slug;
                    break;
                }
            }
        }

        return $found;
    }

    /**
     * @return array{0:?float, 1:?float, 2:string}
     */
    private function extractBudget(string $norm): array
    {
        $parseAmount = static function (string $numStr, string $unit): float {
            $num = (float)str_replace(',', '.', $numStr);
            $u = strtolower(trim($unit));
            if ($u === 'k' || $u === 'nghin' || $u === 'ngan') {
                return $num * 1000;
            }
            if ($u === 'tr' || $u === 'trieu' || $u === 'm' || $u === 'cu') {
                return $num * 1000000;
            }
            return $num < 100 ? $num * 1000000 : $num;
        };

        if (preg_match('/(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tr|trieu|m|cu)?\s*(?:-|den|toi)\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tr|trieu|m|cu)/', $norm, $m)) {
            $unit2 = $m[4];
            $unit1 = $m[2] !== '' ? $m[2] : $unit2;
            $min = $parseAmount($m[1], $unit1);
            $max = $parseAmount($m[3], $unit2);
            if ($min > $max) {
                [$min, $max] = [$max, $min];
            }
            return [$min, $max, number_format($min, 0, ',', '.') . 'đ - ' . number_format($max, 0, ',', '.') . 'đ'];
        }

        if (preg_match('/(?:duoi|nho hon|it hon|toi da|khong qua|<)\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tr|trieu|m|cu)/', $norm, $m)) {
            $max = $parseAmount($m[1], $m[2]);
            return [null, $max, 'Dưới ' . number_format($max, 0, ',', '.') . 'đ'];
        }

        if (preg_match('/(?:tren|lon hon|tu|>)\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tr|trieu|m|cu)/', $norm, $m)) {
            $min = $parseAmount($m[1], $m[2]);
            return [$min, null, 'Trên ' . number_format($min, 0, ',', '.') . 'đ'];
        }

        if (preg_match('/(?:tam|khoang|ngan sach|gia|co)?\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tr|trieu|m|cu)\b/', $norm, $m)) {
            $target = $parseAmount($m[1], $m[2]);
            if ($target >= 100000) {
                $min = max(0, $target * 0.72);
                $max = $target * 1.28;
                return [$min, $max, 'Tầm ' . number_format($target, 0, ',', '.') . 'đ'];
            }
        }

        if (preg_match('/\b(gia re|binh dan|hoc sinh|sinh vien|tiet kiem)\b/', $norm)) {
            return [null, 1200000.0, 'Phổ thông / tiết kiệm (≤ 1.200.000đ)'];
        }
        if (preg_match('/\b(tam trung)\b/', $norm)) {
            return [1200000.0, 2600000.0, 'Tầm trung (1.200.000đ - 2.600.000đ)'];
        }
        if (preg_match('/\b(cao cap|flagship|xin nhat|dat nhat|chuyen nghiep)\b/', $norm)) {
            return [2500000.0, null, 'Cao cấp / thi đấu (≥ 2.500.000đ)'];
        }

        return [null, null, ''];
    }

    /**
     * @return string[]
     */
    private function extractProductKeywords(string $norm): array
    {
        $specificTerms = [
            'astrox', 'nanoflare', 'arcsaber', 'duora', 'voltric',
            'thruster', 'auraspeed', 'drivex', 'jetspeed',
            'axforce', 'halbertec', 'bladex', 'tectonic', 'windstorm',
            'power cushion', '65z', 'aerus', 'eclipsion', 'cascade',
            'viscaria', 'timo boll', 'tenergy', 'dignics', 'hurricane', 'rakza',
            'perseus', 'hyperion', 'magnus', 'vanguard', 'luxx', '16mm', '14mm',
            'pure aero', 'pure drive', 'pro staff', 'blade', 'clash', 'radical',
            'pegasus', 'ultraboost', 'kayano', 'novablast', 'wave', 'galaxy',
            'balo', 'tui', 'cuoc', 'quan can', 'ong cau', 'vo', 'tat',
        ];

        $matched = [];
        foreach ($specificTerms as $term) {
            if (preg_match('/(?<![a-z0-9])' . preg_quote($term, '/') . '(?![a-z0-9])/', $norm) === 1) {
                $matched[] = $term;
            }
        }

        return array_slice($matched, 0, 4);
    }

    private function isFollowUpQuery(string $norm): bool
    {
        return (bool)preg_match('/\b(con|the|vay|sao|them|khac|re hon|dat hon|tam|khoang|duoi|tren|hang|mau nao|cua|so sanh)\b/', $norm);
    }

    /**
     * Retrieve matching active products from MySQL with brand diversification and graceful relaxation.
     *
     * @param array<string, mixed> $analysis
     * @return array<int, array<string, mixed>>
     */
    private function retrieveMatchingProducts(array $analysis, int $limit = 4): array
    {
        if (!$this->pdo instanceof PDO) {
            return [];
        }

        $pool = $this->runProductQuery(
            $analysis['category_slugs'],
            $analysis['brand_slugs'],
            $analysis['min_price'],
            $analysis['max_price'],
            $analysis['keywords'],
            20
        );

        if (count($pool) < 2 && !empty($analysis['keywords'])) {
            $pool = $this->runProductQuery(
                $analysis['category_slugs'],
                $analysis['brand_slugs'],
                $analysis['min_price'],
                $analysis['max_price'],
                [],
                20
            );
        }

        if (empty($pool) && ($analysis['min_price'] !== null || $analysis['max_price'] !== null)) {
            $minRelax = $analysis['min_price'] !== null ? max(0, $analysis['min_price'] * 0.65) : null;
            $maxRelax = $analysis['max_price'] !== null ? $analysis['max_price'] * 1.35 : null;
            $pool = $this->runProductQuery(
                $analysis['category_slugs'],
                $analysis['brand_slugs'],
                $minRelax,
                $maxRelax,
                [],
                20
            );
        }

        if (empty($pool) && !empty($analysis['brand_slugs']) && !empty($analysis['category_slugs'])) {
            $pool = $this->runProductQuery([], $analysis['brand_slugs'], $analysis['min_price'], $analysis['max_price'], [], 20);
            if (empty($pool)) {
                $pool = $this->runProductQuery($analysis['category_slugs'], [], $analysis['min_price'], $analysis['max_price'], [], 20);
            }
        }

        if (empty($pool) && !empty($analysis['wants_products'])) {
            $pool = $this->runProductQuery([], [], $analysis['min_price'], $analysis['max_price'], [], 20);
        }

        return $this->diversifyProducts($pool, $analysis['brand_slugs'], $limit);
    }

    /**
     * Pick a diverse, high-signal top-N list (preferring distinct named brands when user didn't lock a single brand).
     *
     * @param array<int, array<string, mixed>> $pool
     * @param string[] $requestedBrands
     * @return array<int, array<string, mixed>>
     */
    private function diversifyProducts(array $pool, array $requestedBrands, int $limit): array
    {
        if (count($pool) <= $limit) {
            return $pool;
        }

        // If user asked for a single specific brand, just return top $limit
        if (count($requestedBrands) === 1) {
            return array_slice($pool, 0, $limit);
        }

        // Prioritize named flagship brands first, max 1 per brand in pass 1
        $picked = [];
        $usedIds = [];
        $usedBrands = [];

        // Pass 1: Named brands (not generic 'sporthub'), 1 per brand
        foreach ($pool as $item) {
            $bKey = strtolower((string)($item['brand_slug'] ?? ''));
            if ($bKey === '' || $bKey === 'sporthub' || isset($usedBrands[$bKey])) {
                continue;
            }
            $picked[] = $item;
            $usedIds[$item['id']] = true;
            $usedBrands[$bKey] = true;
            if (count($picked) >= $limit) {
                return $picked;
            }
        }

        // Pass 2: Fill remaining slots from pool
        foreach ($pool as $item) {
            if (isset($usedIds[$item['id']])) {
                continue;
            }
            $picked[] = $item;
            $usedIds[$item['id']] = true;
            if (count($picked) >= $limit) {
                break;
            }
        }

        return $picked;
    }

    /**
     * Execute parameterized MySQL product query using positional `?` placeholders.
     *
     * @param string[] $categorySlugs
     * @param string[] $brandSlugs
     * @param ?float $minPrice
     * @param ?float $maxPrice
     * @param string[] $keywords
     * @return array<int, array<string, mixed>>
     */
    private function runProductQuery(
        array $categorySlugs,
        array $brandSlugs,
        ?float $minPrice,
        ?float $maxPrice,
        array $keywords,
        int $limit
    ): array {
        if (!$this->pdo instanceof PDO) {
            return [];
        }

        $where = [
            "p.status = 'active'",
            'p.deleted_at IS NULL',
        ];
        $params = [];

        if (!empty($categorySlugs)) {
            $placeholders = implode(',', array_fill(0, count($categorySlugs), '?'));
            $where[] = "c.category_slug IN ($placeholders)";
            foreach ($categorySlugs as $slug) {
                $params[] = $slug;
            }
        }

        if (!empty($brandSlugs)) {
            $brandParts = [];
            $placeholders = implode(',', array_fill(0, count($brandSlugs), '?'));
            $brandParts[] = "b.brand_slug IN ($placeholders)";
            foreach ($brandSlugs as $slug) {
                $params[] = $slug;
            }
            foreach ($brandSlugs as $slug) {
                $brandParts[] = 'LOWER(p.product_name) LIKE ?';
                $params[] = '%' . str_replace('-', ' ', $slug) . '%';
            }
            $where[] = '(' . implode(' OR ', $brandParts) . ')';
        }

        if ($minPrice !== null) {
            $where[] = 'p.base_price >= ?';
            $params[] = $minPrice;
        }

        if ($maxPrice !== null) {
            $where[] = 'p.base_price <= ?';
            $params[] = $maxPrice;
        }

        if (!empty($keywords)) {
            $kwParts = [];
            foreach ($keywords as $kw) {
                $like = '%' . $kw . '%';
                $kwParts[] = '(LOWER(p.product_name) LIKE ? OR LOWER(COALESCE(p.short_description, "")) LIKE ?)';
                $params[] = $like;
                $params[] = $like;
            }
            $where[] = '(' . implode(' OR ', $kwParts) . ')';
        }

        $sql = "
            SELECT
                p.product_id,
                p.product_slug,
                p.product_name,
                p.base_price,
                p.compare_at_price,
                p.rating_average,
                p.review_count,
                p.purchase_count,
                p.short_description,
                b.brand_name,
                b.brand_slug,
                c.category_name,
                c.category_slug,
                (
                    SELECT pi.image_url
                    FROM product_images pi
                    WHERE pi.product_id = p.product_id
                    ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.image_id ASC
                    LIMIT 1
                ) AS image_url,
                COALESCE((
                    SELECT SUM(GREATEST(vi.quantity - vi.reserved_quantity, 0))
                    FROM product_variants pv
                    INNER JOIN variant_inventories vi ON vi.variant_id = pv.variant_id
                    WHERE pv.product_id = p.product_id AND pv.is_active = 1
                ), 0) AS available_stock
            FROM products p
            LEFT JOIN brands b ON b.brand_id = p.brand_id
            LEFT JOIN categories c ON c.category_id = p.category_id
            WHERE " . implode(' AND ', $where) . "
            ORDER BY
                (available_stock > 0) DESC,
                (b.brand_slug <> 'sporthub') DESC,
                p.purchase_count DESC,
                p.rating_average DESC,
                p.is_featured DESC
            LIMIT ?
        ";

        $params[] = max(1, min(30, $limit));

        try {
            $stmt = $this->pdo->prepare($sql);
            foreach ($params as $idx => $val) {
                $type = is_int($val) ? PDO::PARAM_INT : PDO::PARAM_STR;
                $stmt->bindValue($idx + 1, $val, $type);
            }
            $stmt->execute();
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Throwable $e) {
            return [];
        }

        $result = [];
        foreach ($rows as $row) {
            $price = (float)($row['base_price'] ?? 0);
            $compare = $row['compare_at_price'] !== null ? (float)$row['compare_at_price'] : null;
            $discountPercent = ($compare !== null && $compare > $price && $compare > 0)
                ? (int)round((($compare - $price) / $compare) * 100)
                : 0;

            $shortDesc = trim(strip_tags((string)($row['short_description'] ?? '')));
            if (mb_strlen($shortDesc, 'UTF-8') > 140) {
                $shortDesc = mb_substr($shortDesc, 0, 137, 'UTF-8') . '...';
            }

            $result[] = [
                'id' => (int)$row['product_id'],
                'slug' => (string)$row['product_slug'],
                'name' => (string)$row['product_name'],
                'brand_name' => (string)($row['brand_name'] ?? ''),
                'brand_slug' => (string)($row['brand_slug'] ?? ''),
                'category_name' => (string)($row['category_name'] ?? ''),
                'price' => $price,
                'compare_at_price' => $compare,
                'discount_percent' => $discountPercent,
                'rating' => round((float)($row['rating_average'] ?? 0), 1),
                'review_count' => (int)($row['review_count'] ?? 0),
                'stock' => (int)($row['available_stock'] ?? 0),
                'image_url' => (string)($row['image_url'] ?? ''),
                'short_description' => $shortDesc,
            ];
        }

        return $result;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function fetchActiveCoupons(): array
    {
        if (!$this->pdo instanceof PDO) {
            return [];
        }

        try {
            $stmt = $this->pdo->query(
                "SELECT code, coupon_name, description, discount_type, discount_value, maximum_discount, minimum_order_amount
                 FROM coupons
                 WHERE is_active = 1
                   AND (starts_at IS NULL OR starts_at <= NOW())
                   AND (expires_at IS NULL OR expires_at >= NOW())
                   AND (usage_limit IS NULL OR used_count < usage_limit)
                 ORDER BY coupon_id ASC
                 LIMIT 6"
            );
            return $stmt ? $stmt->fetchAll(PDO::FETCH_ASSOC) : [];
        } catch (Throwable $e) {
            return [];
        }
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function fetchActiveStores(): array
    {
        if (!$this->pdo instanceof PDO) {
            return [];
        }

        try {
            $stmt = $this->pdo->query(
                "SELECT location_code, location_name, address
                 FROM inventory_locations
                 WHERE is_active = 1 AND address IS NOT NULL AND address <> ''
                   AND location_code LIKE 'ZOSAN-%'
                 ORDER BY location_id ASC
                 LIMIT 6"
            );
            return $stmt ? $stmt->fetchAll(PDO::FETCH_ASSOC) : [];
        } catch (Throwable $e) {
            return [];
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function fetchCatalogOverview(): array
    {
        if (!$this->pdo instanceof PDO) {
            return ['total_active' => 482];
        }

        try {
            $stmt = $this->pdo->query("SELECT COUNT(*) FROM products WHERE status = 'active' AND deleted_at IS NULL");
            $total = $stmt ? (int)$stmt->fetchColumn() : 482;
            return ['total_active' => $total];
        } catch (Throwable $e) {
            return ['total_active' => 482];
        }
    }

    private function formatContextBlock(
        array $analysis,
        array $products,
        array $coupons,
        array $stores,
        array $catalogStats
    ): string {
        $lines = [
            '[DỮ LIỆU THỰC TẾ TỪ HỆ THỐNG SPORTHUB]',
            '- Tổng sản phẩm chính hãng đang kinh doanh: ' . ($catalogStats['total_active'] ?? 482) . ' sản phẩm.',
        ];

        $detectedBits = [];
        if (!empty($analysis['sport_label'])) {
            $detectedBits[] = 'Bộ môn: ' . $analysis['sport_label'];
        }
        if (!empty($analysis['brand_slugs'])) {
            $detectedBits[] = 'Hãng quan tâm: ' . implode(', ', $analysis['brand_slugs']);
        }
        if (!empty($analysis['budget_label'])) {
            $detectedBits[] = 'Ngân sách: ' . $analysis['budget_label'];
        }
        if (!empty($analysis['traits'])) {
            $detectedBits[] = 'Nhu cầu/đặc điểm: ' . implode(', ', $analysis['traits']);
        }
        if (!empty($detectedBits)) {
            $lines[] = '- Tóm tắt nhu cầu khách vừa nêu: ' . implode(' | ', $detectedBits);
        }

        if (!empty($products)) {
            $lines[] = "\n[SẢN PHẨM PHÙ HỢP ĐANG CÓ TRÊN WEBSITE SPORTHUB — HÃY CHỈ GỢI Ý TỪ DANH SÁCH NÀY]";
            foreach ($products as $idx => $p) {
                $price = number_format((float)$p['price'], 0, ',', '.') . 'đ';
                $discount = $p['discount_percent'] > 0 ? " (giảm {$p['discount_percent']}%)" : '';
                $rating = $p['rating'] > 0 ? " | {$p['rating']}★" : '';
                $stock = $p['stock'] > 0 ? "Còn {$p['stock']} sp" : 'Tạm hết hàng';
                $desc = $p['short_description'] !== '' ? " — Mô tả: {$p['short_description']}" : '';
                $lines[] = ($idx + 1) . ". {$p['name']} | Hãng: {$p['brand_name']} | Danh mục: {$p['category_name']} | Giá: {$price}{$discount}{$rating} | Kho: {$stock}{$desc}";
            }
            $lines[] = '(Lưu ý: Giao diện chat sẽ tự động hiển thị thẻ sản phẩm bấm được cho các mẫu trên ngay dưới câu trả lời của bạn.)';
        }

        if (!empty($coupons)) {
            $lines[] = "\n[MÃ GIẢM GIÁ ĐANG HOẠT ĐỘNG]";
            foreach ($coupons as $c) {
                $desc = trim((string)($c['description'] ?? $c['coupon_name'] ?? ''));
                $lines[] = "- Mã `{$c['code']}`: {$desc}";
            }
            $lines[] = '- Freeship tự động cho đơn từ 1.000.000đ.';
        }

        if (!empty($stores)) {
            $lines[] = "\n[HỆ THỐNG CỬA HÀNG & CỤM SÂN O2O SPORTHUB (NHẬN 2H / ĐAN VỢT / DÁN MẶT)]";
            foreach ($stores as $s) {
                $lines[] = "- {$s['location_name']}: {$s['address']}";
            }
        }

        return implode("\n", $lines);
    }

    /**
     * @return string[]
     */
    private function buildQuickReplies(array $analysis, array $products): array
    {
        $sport = $analysis['sport_label'] ?? '';

        if ($sport === 'Cầu lông') {
            return [
                'Gợi ý mức căng cước & loại cước phù hợp',
                'Tư vấn thêm giày cầu lông bám sân',
                'Có mã giảm giá & nhận hàng 2H không?',
            ];
        }
        if ($sport === 'Bóng bàn') {
            return [
                'Gợi ý mặt vợt dễ kiểm soát cho người mới',
                'SportHub có hỗ trợ dán mặt vợt không?',
                'Xem các mã giảm giá đang áp dụng',
            ];
        }
        if ($sport === 'Pickleball') {
            return [
                'So sánh vợt Pickleball lõi 16mm và 14mm',
                'Gợi ý giày đánh sân chống lật cổ chân',
                'Có mã giảm giá nào cho vợt Pickleball?',
            ];
        }
        if ($sport === 'Tennis') {
            return [
                'So sánh vợt Tennis Wilson và Babolat',
                'Người mới nên chọn vợt bao nhiêu gram?',
                'Dịch vụ đan cước & nhận tại Store 2H',
            ];
        }
        if ($sport === 'Giày thể thao & Chạy bộ') {
            return [
                'Cách chọn size giày cho chân bè ngang',
                'Có nên mang giày chạy bộ vào sân cầu lông?',
                'Xem mã giảm giá & đổi size 30 ngày',
            ];
        }
        if (!empty($analysis['wants_voucher'])) {
            return [
                'Tư vấn vợt cầu lông 4U tầm 2 triệu',
                'Gợi ý vợt Pickleball mặt carbon thô',
                'Hệ thống cửa hàng nhận hàng 2H ở đâu?',
            ];
        }
        if (!empty($products)) {
            return [
                'So sánh nhanh Yonex và Victor',
                'Hiện có mã giảm giá nào áp được?',
                'Chính sách đổi trả & nhận hàng 2H',
            ];
        }

        return [
            'Tư vấn vợt cầu lông 4U tầm 2 triệu cho người mới',
            'So sánh vợt Pickleball lõi 16mm và 14mm',
            'Giày cầu lông bám sân cho chân bè ngang',
        ];
    }

    private function normalizeText(string $text): string
    {
        $text = mb_strtolower(trim($text), 'UTF-8');
        $map = [
            'à' => 'a', 'á' => 'a', 'ạ' => 'a', 'ả' => 'a', 'ã' => 'a',
            'â' => 'a', 'ầ' => 'a', 'ấ' => 'a', 'ậ' => 'a', 'ẩ' => 'a', 'ẫ' => 'a',
            'ă' => 'a', 'ằ' => 'a', 'ắ' => 'a', 'ặ' => 'a', 'ẳ' => 'a', 'ẵ' => 'a',
            'è' => 'e', 'é' => 'e', 'ẹ' => 'e', 'ẻ' => 'e', 'ẽ' => 'e',
            'ê' => 'e', 'ề' => 'e', 'ế' => 'e', 'ệ' => 'e', 'ể' => 'e', 'ễ' => 'e',
            'ì' => 'i', 'í' => 'i', 'ị' => 'i', 'ỉ' => 'i', 'ĩ' => 'i',
            'ò' => 'o', 'ó' => 'o', 'ọ' => 'o', 'ỏ' => 'o', 'õ' => 'o',
            'ô' => 'o', 'ồ' => 'o', 'ố' => 'o', 'ộ' => 'o', 'ổ' => 'o', 'ỗ' => 'o',
            'ơ' => 'o', 'ờ' => 'o', 'ớ' => 'o', 'ợ' => 'o', 'ở' => 'o', 'ỡ' => 'o',
            'ù' => 'u', 'ú' => 'u', 'ụ' => 'u', 'ủ' => 'u', 'ũ' => 'u',
            'ư' => 'u', 'ừ' => 'u', 'ứ' => 'u', 'ự' => 'u', 'ử' => 'u', 'ữ' => 'u',
            'ỳ' => 'y', 'ý' => 'y', 'ỵ' => 'y', 'ỷ' => 'y', 'ỹ' => 'y',
            'đ' => 'd',
        ];
        $text = strtr($text, $map);
        $text = preg_replace('/\s+/', ' ', $text) ?? $text;
        return trim($text);
    }
}
