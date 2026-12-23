<?php

declare(strict_types=1);

require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/BookingFinance.php';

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
        $courts = [];
        $coupons = [];
        $stores = [];
        $catalogStats = $this->fetchCatalogOverview();

        if ($this->pdo instanceof PDO) {
            if (!empty($analysis['wants_court'])) {
                $courtLookup = $this->retrieveMatchingCourts($analysis, 3);
                $courts = $courtLookup['courts'];
                $analysis['court_match_meta'] = $courtLookup['meta'];
            }

            if (
                empty($analysis['is_policy_question'])
                && (
                    $analysis['wants_products']
                    || (!empty($analysis['brand_slugs']) && empty($analysis['is_pure_knowledge']) && empty($analysis['wants_court']))
                    || ($analysis['min_price'] !== null && empty($analysis['wants_court']))
                    || ($analysis['max_price'] !== null && empty($analysis['wants_court']))
                    || (!empty($analysis['keywords']) && empty($analysis['is_pure_knowledge']) && empty($analysis['wants_court']))
                )
            ) {
                $products = $this->retrieveMatchingProducts($analysis, 3);
            }

            if ($analysis['wants_voucher']) {
                $coupons = $this->fetchActiveCoupons();
            }

            if ($analysis['wants_store_o2o']) {
                $stores = $this->fetchActiveStores();
            }
        }

        $contextBlock = $this->formatContextBlock($analysis, $products, $courts, $coupons, $stores, $catalogStats);
        $quickReplies = $this->buildQuickReplies($analysis, $products, $courts);

        return [
            'analysis' => $analysis,
            'recommended_products' => $products,
            'recommended_courts' => $courts,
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
            'Bạn là **Trợ lý Tư vấn SportHub** — chuyên tư vấn dụng cụ thể thao và đặt sân trực tuyến của nền tảng SportHub.',

            "QUY TẮC TRẢ LỜI BẮT BUỘC (ƯU TIÊN TUYỆT ĐỐI):\n"
            . "1. **Đi thẳng vào trọng tâm ngay câu đầu tiên**: KHÔNG chào hỏi sáo rỗng, KHÔNG cảm ơn thừa, KHÔNG kết bài kiểu mẫu (*\"Chúc bạn thi đấu thành công!\"*, *\"Hy vọng thông tin hữu ích!\"*).\n"
            . "2. **Chỉ trả lời đúng thứ khách hỏi**:\n"
            . "   - Khách hỏi sản phẩm → chỉ phân tích ngắn 2–3 mẫu có trong danh sách dữ liệu thật + 1 lý do cốt lõi vì sao hợp (không tự ý kể thêm chính sách đổi trả, tra cứu đơn, địa chỉ cửa hàng hay mã giảm giá nếu khách không hỏi).\n"
            . "   - Khách hỏi đặt sân → chỉ đưa danh sách sân thật, giá/giờ, giờ mở cửa và số khung giờ còn trống; mời bấm thẻ sân bên dưới.\n"
            . "   - Khách hỏi kỹ thuật (3U/4U/5U, mức căng cước, lõi 16mm/14mm, chọn size giày) → gạch đầu dòng thực chiến, dễ áp dụng ngay.\n"
            . "   - Khách hỏi chính sách / voucher / cửa hàng → nêu đúng điều kiện, con số chính xác, ngắn gọn.\n"
            . "3. **Ngắn gọn 55–125 từ**: Tối đa 3–4 gạch đầu dòng súc tích, dễ quét mắt. Vì giao diện đã hiển thị thẻ sản phẩm/sân ngay bên dưới, KHÔNG lặp lại mô tả dài hay số lượng tồn kho chi tiết.\n"
            . "4. **Bám 100% dữ liệu thật**: Chỉ nhắc tên sản phẩm, giá bán, tên sân, khung giờ trống và mã giảm giá CÓ TRONG `[DỮ LIỆU THỰC TẾ TỪ HỆ THỐNG SPORTHUB]`. Tuyệt đối KHÔNG tự bịa tên model, giá hay slot sân.\n"
            . "5. **Không lộ đường dẫn kỹ thuật**: TUYỆT ĐỐI KHÔNG viết `/order-tracking`, `/orders`, `/courts`, `/products`, `/court-bookings`. Gọi tự nhiên là **Tra cứu đơn**, **Đơn hàng của tôi**, **Đặt sân**, **Sản phẩm**, **Lịch đặt sân**.\n"
            . "6. **Chuẩn tiếng Việt & thuật ngữ thể thao**: Dùng dấu chấm cho giá (`1.510.000đ`), dùng đúng thuật ngữ từng môn (cầu lông gọi là *quả cầu / cảm giác cầu*, tuyệt đối không gọi là *bóng*).\n"
            . "7. **Hỏi thêm tối đa 1 câu ngắn** ở cuối CHỈ KHI thật sự thiếu thông tin để lọc (tầm giá, khu vực hoặc lối đánh).\n"
            . "8. **Giữ đúng phạm vi SportHub**: Trả lời bằng tiếng Việt (hoặc tiếng Anh nếu khách hỏi tiếng Anh). Nếu hỏi ngoài thể thao/mua sắm SportHub, từ chối ngắn gọn trong 1–2 câu. Không nhắc đối thủ bán lẻ khác.",

            "KIẾN THỨC CHUYÊN MÔN THAM CHIẾU (CHỈ DÙNG PHẦN LIÊN QUAN):\n"
            . "- Cầu lông: Yonex (Astrox thiên công nặng đầu, Nanoflare tốc độ nhẹ đầu, Arcsaber công thủ toàn diện; giày 65Z/Aerus), Victor (Thruster công, Auraspeed nhanh, DriveX cân bằng), Li-Ning (Axforce công, Halbertec kiểm soát, Bladex nhanh), Kumpoo/FELET/Apacs/Hundred/ProKennex (dễ thuần, hợp người mới & phong trào).\n"
            . "- Bóng bàn: Butterfly (Viscaria/Timo Boll ALC, mặt Tenergy/Dignics), DHS (Hurricane 3 bám xoáy, Long 5), Yasaka (Rakza kiểm soát).\n"
            . "- Pickleball: Joola, Selkirk, Six Zero, Facolos, Head (lõi 16mm êm tay/kiểm soát; lõi 14mm nảy mạnh/tấn công; mặt Raw Carbon T700 tạo xoáy).\n"
            . "- Tennis: Wilson (Blade cảm giác, Clash êm tay, Pro Staff kiểm soát), Babolat (Pure Aero xoáy, Pure Drive trợ lực).\n"
            . "- Giày: ASICS/Mizuno/Yonex Wide hợp chân bè châu Á; đế non-marking chống lật cổ chân khi đánh sân.\n"
            . "- Dịch vụ SportHub (chỉ nhắc khi khách hỏi): Đan cước theo số kg, dán mặt vợt bóng bàn miễn phí công, nhận hàng 2H tại cửa hàng, freeship đơn từ 1.000.000đ, đổi trả 30 ngày.",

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
        $courts = $adviceContext['recommended_courts'] ?? [];
        $coupons = $adviceContext['coupons'] ?? [];
        $stores = $adviceContext['stores'] ?? [];
        $norm = (string)($analysis['normalized'] ?? '');
        $sport = (string)($analysis['sport_label'] ?? '');
        $brands = $analysis['brand_slugs'] ?? [];
        $traits = $analysis['traits'] ?? [];

        // 1. Out-of-scope guard (math, coding, politics, weather, etc.)
        if ($this->isClearlyOffTopic($norm, $analysis)) {
            return "Mình chỉ hỗ trợ tư vấn **dụng cụ thể thao & đặt sân trên SportHub**, xin phép không trả lời nội dung ngoài phạm vi thể thao.\n"
                . "Bạn cần chọn **vợt, giày, phụ kiện** hay kiểm tra **sân trống** theo khu vực nào?";
        }

        // 2. Pure greeting
        if (preg_match('/^(xin chao|chao|hello|hi|hey|alo|chao ban|chao shop|hi shop)\b/', $norm) && empty($products) && empty($courts) && !$analysis['wants_voucher'] && !$analysis['wants_store_o2o']) {
            return "Chào bạn! Mình có thể hỗ trợ ngay:\n"
                . "- **Tìm & đặt sân**: Kiểm tra giờ trống, giá theo giờ (Cầu lông, Pickleball, Tennis, Bóng đá).\n"
                . "- **Chọn dụng cụ theo ngân sách**: Vợt cầu lông, Pickleball, Tennis, bóng bàn, giày bám sân.\n"
                . "Bạn đang cần tìm sân ở khu vực nào hay chọn dụng cụ tầm giá bao nhiêu?";
        }

        // 3. Voucher / Promotion inquiry
        if (!empty($analysis['wants_voucher']) && !$analysis['wants_products'] && empty($brands)) {
            $lines = ['**Mã ưu đãi đang áp dụng tại bước Thanh toán:**'];
            foreach ($coupons as $c) {
                $desc = trim((string)($c['description'] ?? $c['coupon_name'] ?? ''));
                $lines[] = '- **' . $c['code'] . '**: ' . $desc;
            }
            $lines[] = '- **Freeship tự động**: Đơn từ **1.000.000đ**.';
            return implode("\n", $lines);
        }

        // 4. O2O Store / Stringing / Rubber Gluing inquiry
        if (!empty($analysis['wants_store_o2o']) && empty($products)) {
            $lines = ['**Hệ thống cửa hàng & cụm sân SportHub (nhận 2H, đan cước & dán mặt vợt miễn phí công):**'];
            foreach ($stores as $s) {
                $lines[] = '- **' . $s['location_name'] . '**: ' . $s['address'];
            }
            $lines[] = 'Chọn **Nhận tại cửa hàng 2H** khi thanh toán và ghi chú mức căng (kg) nếu cần đan sẵn.';
            return implode("\n", $lines);
        }

        // 5. Warranty / Return / Shipping / Payment / Order tracking policies (STRICT PRIORITY)
        if (!empty($analysis['is_policy_question'])) {
            if (preg_match('/\b(bao hanh)\b/', $norm)) {
                return "**Chính sách bảo hành chính hãng SportHub:**\n"
                    . "- **Thời hạn**: **3 – 6 tháng** tùy hãng đối với lỗi kỹ thuật từ nhà sản xuất.\n"
                    . "- **Không áp dụng**: Gãy khung do va chạm mạnh, căng cước vượt mức tối đa khuyến nghị hoặc bảo quản nhiệt độ cao.\n"
                    . "- **Hỗ trợ đổi mới**: Gửi yêu cầu tại mục **Đơn hàng của tôi** hoặc mang trực tiếp đến cửa hàng SportHub.";
            }

            if (preg_match('/\b(doi tra|hoan tien|doi size)\b/', $norm)) {
                return "**Chính sách đổi trả & hoàn tiền (30 ngày):**\n"
                    . "- Hỗ trợ **đổi size giày/trang phục** hoặc **đổi trả lỗi NSX** trong **30 ngày** từ lúc nhận hàng.\n"
                    . "- Điều kiện: Còn nguyên tem mác, hộp/túi và chưa sử dụng ngoài sân.\n"
                    . "- Cách gửi: Vào **Đơn hàng của tôi** → chọn đơn → bấm **Đổi trả / Hoàn tiền**.";
            }

            if (preg_match('/\b(van chuyen|giao hang|phi ship|ship)\b/', $norm)) {
                return "**Giao nhận & phí vận chuyển SportHub:**\n"
                    . "- **Freeship toàn quốc**: Đơn từ **1.000.000đ** (hoặc mã **FREESHIP30K** cho đơn từ 300.000đ).\n"
                    . "- **Tiêu chuẩn**: 2 – 4 ngày làm việc | **Nhanh 24H / 2H**: Nội thành TP.HCM & Hà Nội.\n"
                    . "- **Nhận tại cửa hàng 2H (0đ)**: Hỗ trợ đan cước / dán mặt vợt sẵn trước khi ghé lấy.";
            }

            if (preg_match('/\b(thanh toan|vnpay|cod|tra gop)\b/', $norm)) {
                return "**Phương thức thanh toán tại SportHub:**\n"
                    . "- **COD**: Thanh toán tiền mặt khi nhận hàng.\n"
                    . "- **VNPay / Chuyển khoản QR**: Xác nhận tự động.\n"
                    . "- **Trả góp 0%**: Áp dụng cho đơn từ 3.000.000đ.";
            }

            return "**Tra cứu & hỗ trợ đơn hàng SportHub:**\n"
                . "- **Tra cứu nhanh**: Chọn mục **Tra cứu đơn** trên thanh menu, nhập mã đơn (`#ZS...`) kèm Email hoặc SĐT.\n"
                . "- **Theo dõi chi tiết & đổi trả**: Vào **Đơn hàng của tôi** để xem tiến trình giao nhận hoặc gửi yêu cầu đổi trả 30 ngày.";
        }

        // 5B. Court booking cancellation / refund policy
        if (!empty($analysis['wants_court_policy'])) {
            $policy = BookingFinance::policy();
            return "**Chính sách hủy lịch & hoàn tiền đặt sân:**\n"
                . "- **Hủy trước ≥ {$policy['full_refund_hours']} giờ**: Hoàn **100%** số tiền đã thanh toán.\n"
                . "- **Hủy trước {$policy['partial_refund_hours']} – dưới {$policy['full_refund_hours']} giờ**: Hoàn **{$policy['partial_refund_percent']}%**.\n"
                . "- **Hủy muộn hơn {$policy['partial_refund_hours']} giờ**: Không hoàn tiền.\n"
                . "- Hủy trực tiếp tại **Lịch đặt sân của tôi** rồi gửi yêu cầu hoàn để Admin duyệt và chi hoàn.";
        }

        // 6. Live MySQL Court booking inquiry
        if (!empty($analysis['wants_court']) && empty($products)) {
            if (!empty($courts)) {
                $cf = $analysis['court_filters'] ?? [];
                $cm = $analysis['court_match_meta'] ?? [];
                $dateLabel = ($cf['target_date_label'] ?? 'hôm nay');
                $headingBits = [];
                if (!empty($cf['court_type'])) {
                    $headingBits[] = $cf['court_type'];
                }
                if (!empty($cf['location_label']) && empty($cm['relaxed_location'])) {
                    $headingBits[] = $cf['location_label'];
                }
                if (!empty($cf['sort_cheapest'])) {
                    $headingBits[] = 'giá tốt nhất';
                }
                $lines = [];
                if (!empty($cm['relaxed_location']) && !empty($cf['location_label'])) {
                    $sportTxt = !empty($cf['court_type']) ? (' ' . $cf['court_type']) : '';
                    $lines[] = "SportHub hiện chưa có cụm sân{$sportTxt} tại **{$cf['location_label']}**. Các cụm sân{$sportTxt} khác đang mở đặt:";
                } else {
                    $lines[] = !empty($headingBits)
                        ? '**Cụm sân phù hợp (' . implode(' · ', $headingBits) . '):**'
                        : '**Cụm sân đang mở đặt trên SportHub:**';
                }
                foreach ($courts as $c) {
                    $priceFrom = number_format((float)$c['price_from'], 0, ',', '.') . 'đ';
                    $priceTo = number_format((float)$c['price_to'], 0, ',', '.') . 'đ';
                    $priceStr = ((float)$c['price_from'] < (float)$c['price_to'])
                        ? "{$priceFrom}–{$priceTo}/giờ"
                        : "{$priceFrom}/giờ";
                    $slotsStr = !empty($c['is_closed'])
                        ? "Nghỉ {$dateLabel}"
                        : ((int)$c['free_slots_count'] > 0
                            ? "còn **{$c['free_slots_count']} khung trống** {$dateLabel}"
                                . (!empty($c['sample_free_slots']) ? ' (' . implode(', ', array_slice($c['sample_free_slots'], 0, 2)) . ')' : '')
                            : "kín lịch {$dateLabel}");
                    $area = trim(implode(', ', array_filter([$c['district'] ?? '', $c['province'] ?? ''])));
                    $lines[] = "- **{$c['court_name']}** ({$area}) — **{$priceStr}**, {$slotsStr}.";
                }
                $lines[] = 'Bấm vào thẻ sân bên dưới để chọn khung giờ và đặt ngay.';
                return implode("\n", $lines);
            }

            return "Chưa có sân khớp đúng bộ lọc này. Bạn cho mình biết **bộ môn** và **tỉnh/thành phố** (TP.HCM, Hà Nội, Đà Nẵng, Cần Thơ, Quảng Ninh) để mình kiểm tra giờ trống ngay nhé.";
        }

        // 7. Deep Sports & Brand Technical Reasoning + Live MySQL Product Recommendations
        $sections = [];

        // 7a. Domain-specific reasoning block
        $expertAdvice = $this->buildDomainReasoningBlock($norm, $sport, $brands, $traits, $analysis);
        if ($expertAdvice !== '') {
            $sections[] = $expertAdvice;
        }

        // 7b. Live MySQL product recommendations (concise — cards below already show full price/stock)
        if (!empty($products)) {
            $header = !empty($analysis['budget_label'])
                ? "**Top lựa chọn phù hợp ({$analysis['budget_label']}):**"
                : '**Top lựa chọn phù hợp trên SportHub:**';

            $pLines = [$header];
            foreach ($products as $p) {
                $priceStr = number_format((float)$p['price'], 0, ',', '.') . 'đ';
                $fitNote = $this->inferShortFitReason($p, $sport, $traits);
                $pLines[] = "- **{$p['name']}** — **{$priceStr}**{$fitNote}";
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
                $missing[] = '**tầm giá**';
            }
            if (empty($analysis['traits'])) {
                $missing[] = '**lối đánh**';
            }
            if (!empty($missing)) {
                return 'Bấm thẻ sản phẩm bên dưới để xem chi tiết, hoặc cho mình biết thêm ' . implode(' và ', $missing) . ' để lọc sát hơn.';
            }
            return 'Bấm vào thẻ bên dưới để xem thông số & đặt mua, hoặc nhắn mình nếu muốn so sánh 2 mẫu cụ thể.';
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
        $wantsStoreO2O = (bool)preg_match('/\b(cua hang|chi nhanh|showroom|store|nhan 2h|hoa toc|lay tai|dan cuoc|dan vot|dan mat|thu giay)\b/', $currentNorm);
        $wantsCourtPolicy = (bool)preg_match('/\b(huy\s+(?:lich\s+)?(?:dat\s+)?san|hoan\s+tien\s+(?:dat\s+)?san|chinh\s+sach\s+(?:huy|dat)\s+(?:lich\s+)?san)\b/', $currentNorm)
            || (preg_match('/\b(huy|hoan tien)\b/', $currentNorm) && preg_match('/\b(dat san|lich dat san|lich san|booking)\b/', $currentNorm));
        $wantsCourt = $wantsCourtPolicy || (bool)preg_match(
            '/\b(dat san|thue san|gio san|cum san|san cau long|san pickleball|san tennis|san bong da|san da bong|san tap|san nao|tim san|gio mo cua|mo cua may gio|con trong|slot trong|khung gio trong|gia san|gia thue san|book court|book a court)\b/',
            $currentNorm
        );
        $courtFilters = $this->extractCourtFilters($currentNorm, $combinedNorm, $wantsCourt);
        if (!$wantsCourt && !empty($courtFilters['location_terms']) && preg_match('/\b(san|choi|mo cua|may gio|trong)\b/', $currentNorm)) {
            $wantsCourt = true;
            $courtFilters = $this->extractCourtFilters($currentNorm, $combinedNorm, true);
        }

        $wantsOrderHelp = !$wantsCourtPolicy && (bool)preg_match('/\b(chinh sach|tra cuu|don hang|van don|giao hang|van chuyen|phi ship|doi tra|doi size|bao hanh|hoan tien|thanh toan|vnpay|cod|tra gop)\b/', $currentNorm);
        $wantsBrandInfo = (bool)preg_match('/\b(so sanh|hang nao|thuong hieu|brand|khac nhau|nen chon|tot hon)\b/', $currentNorm);

        $isPolicyQuestion = $wantsOrderHelp;
        $isPureKnowledge = !$wantsCourt && (bool)preg_match('/\b(size vot|loai size|co nhung loai|thong so|nhu nao|la gi|tai sao|khac nhau|bao nhieu kg|muc cang|bao nhieu gram|cach chon)\b/', $currentNorm)
            && !preg_match('/\b(mua|goi y mau|tim mau|de xuat|tam \d|duoi \d|tren \d|\d+\s*(k|tr|trieu))\b/', $currentNorm);

        $gearProbeNorm = preg_replace('/\b(quan vot|tat ca)\b/', ' ', $currentNorm) ?? $currentNorm;
        $rawLower = mb_strtolower($message, 'UTF-8');
        $explicitGearMention = (bool)preg_match(
            '/\b(vot|giay|cot vot|mat vot|paddle|balo|tui|phu kien|cuoc|quan can|ong cau|ao the thao|ao cau long|quan the thao|quan short|vo the thao|tat the thao)\b/',
            $gearProbeNorm
        ) || (bool)preg_match('/(?:^|\s)(quần\s+(?!vợt)|áo\s+|vớ\s+)(?:thể thao|cầu lông|tennis|pickleball|short|tập|thi đấu)?/u', $rawLower);

        $wantsProducts = !$isPolicyQuestion && !$isPureKnowledge && (!$wantsCourt || $explicitGearMention) && (bool)preg_match(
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
        } elseif ($wantsCourt && !$explicitGearMention) {
            $categorySlugs = [];
            $wantsProducts = false;
        } elseif (($wantsVoucher || $wantsStoreO2O) && !$wantsProducts && empty($brandSlugs) && empty($categorySlugs) && $minPrice === null && $maxPrice === null) {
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
            'wants_court_policy' => $wantsCourtPolicy,
            'court_filters' => $courtFilters,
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

    /**
     * Extract court booking search filters (sport type, province/district, date, sort).
     *
     * @return array<string, mixed>
     */
    private function extractCourtFilters(string $currentNorm, string $combinedNorm, bool $isCourtContext): array
    {
        $source = $isCourtContext ? $currentNorm : $combinedNorm;

        $courtType = '';
        if (preg_match('/\b(cau long|badminton)\b/', $source)) {
            $courtType = 'Cầu lông';
        } elseif (preg_match('/\b(pickleball|pickle)\b/', $source)) {
            $courtType = 'Pickleball';
        } elseif (preg_match('/\b(bong da|da bong|football|soccer)\b/', $source)) {
            $courtType = 'Bóng đá';
        } elseif (preg_match('/\b(tennis|quan vot)\b/', $source)) {
            $courtType = 'Tennis';
        }

        $locationAliases = [
            'Hồ Chí Minh' => ['ho chi minh', 'tp hcm', 'tphcm', 'hcm', 'sai gon', 'saigon'],
            'Hà Nội' => ['ha noi', 'hanoi'],
            'Đà Nẵng' => ['da nang', 'danang'],
            'Cần Thơ' => ['can tho', 'cantho'],
            'Quảng Ninh' => ['quang ninh', 'ha long'],
            'Thủ Đức' => ['thu duc'],
            'Xuân Hòa' => ['xuan hoa'],
            'Tân Sơn Hòa' => ['tan son hoa'],
            'An Phú' => ['an phu'],
            'Cầu Giấy' => ['cau giay'],
            'Mỹ Đình' => ['my dinh'],
            'Từ Liêm' => ['tu liem'],
            'Hòa Xuân' => ['hoa xuan'],
            'Hải Châu' => ['hai chau'],
            'Ninh Kiều' => ['ninh kieu'],
            'Bãi Cháy' => ['bai chay'],
        ];

        $locationTerms = [];
        foreach ($locationAliases as $canonical => $aliases) {
            foreach ($aliases as $alias) {
                if (preg_match('/\b' . preg_quote($alias, '/') . '\b/', $source)) {
                    $locationTerms[] = $canonical;
                    break;
                }
            }
        }
        $locationTerms = array_values(array_unique($locationTerms));

        $tz = new DateTimeZone('Asia/Ho_Chi_Minh');
        $today = new DateTimeImmutable('now', $tz);
        $targetDate = $today->format('Y-m-d');
        $targetDateLabel = 'hôm nay';
        if (preg_match('/\b(hom nay|today)\b/', $currentNorm)) {
            $targetDate = $today->format('Y-m-d');
            $targetDateLabel = 'hôm nay';
        } elseif (preg_match('/\b(ngay mai|mai|tomorrow)\b/', $currentNorm)) {
            $targetDate = $today->modify('+1 day')->format('Y-m-d');
            $targetDateLabel = 'ngày mai';
        } elseif (preg_match('/\b(ngay kia|ngay mot)\b/', $currentNorm)) {
            $targetDate = $today->modify('+2 days')->format('Y-m-d');
            $targetDateLabel = 'ngày kia';
        }

        $sortCheapest = (bool)preg_match('/\b(re nhat|gia re|tiet kiem|thap nhat|binh dan|cheapest)\b/', $currentNorm);

        return [
            'court_type' => $courtType,
            'location_terms' => $locationTerms,
            'location_label' => implode(', ', $locationTerms),
            'target_date' => $targetDate,
            'target_date_label' => $targetDateLabel,
            'sort_cheapest' => $sortCheapest,
        ];
    }

    /**
     * Retrieve live active courts with operating hours, pricing rules, and real free slots from MySQL.
     *
     * @param array<string, mixed> $analysis
     * @return array{courts: array<int, array<string, mixed>>, meta: array<string, bool>}
     */
    private function retrieveMatchingCourts(array $analysis, int $limit = 4): array
    {
        $meta = ['relaxed_price' => false, 'relaxed_location' => false, 'relaxed_sport' => false];
        if (!$this->pdo instanceof PDO) {
            return ['courts' => [], 'meta' => $meta];
        }

        $filters = $analysis['court_filters'] ?? [];
        $courtType = (string)($filters['court_type'] ?? '');
        $locationTerms = is_array($filters['location_terms'] ?? null) ? $filters['location_terms'] : [];
        $maxPrice = $analysis['max_price'] ?? null;
        $sortCheapest = !empty($filters['sort_cheapest']);
        $targetDate = (string)($filters['target_date'] ?? (new DateTimeImmutable('now', new DateTimeZone('Asia/Ho_Chi_Minh')))->format('Y-m-d'));

        $rows = $this->runCourtQuery($courtType, $locationTerms, $maxPrice, $sortCheapest, $targetDate, $limit);
        if (empty($rows) && $maxPrice !== null) {
            $meta['relaxed_price'] = true;
            $rows = $this->runCourtQuery($courtType, $locationTerms, null, $sortCheapest, $targetDate, $limit);
        }
        if (empty($rows) && !empty($locationTerms) && $courtType !== '') {
            $meta['relaxed_location'] = true;
            $rows = $this->runCourtQuery($courtType, [], null, $sortCheapest, $targetDate, $limit);
        }
        if (empty($rows) && ($courtType !== '' || !empty($locationTerms))) {
            $meta['relaxed_location'] = !empty($locationTerms);
            $meta['relaxed_sport'] = $courtType !== '';
            $rows = $this->runCourtQuery('', [], null, $sortCheapest, $targetDate, $limit);
        }

        return ['courts' => $rows, 'meta' => $meta];
    }

    /**
     * Execute live parameterized MySQL query for courts + operating hours + pricing + slot availability.
     *
     * @param string[] $locationTerms
     * @return array<int, array<string, mixed>>
     */
    private function runCourtQuery(
        string $courtType,
        array $locationTerms,
        ?float $maxPrice,
        bool $sortCheapest,
        string $targetDate,
        int $limit
    ): array {
        if (!$this->pdo instanceof PDO) {
            return [];
        }

        $tz = new DateTimeZone('Asia/Ho_Chi_Minh');
        $parsedDate = DateTimeImmutable::createFromFormat('!Y-m-d', $targetDate, $tz) ?: new DateTimeImmutable('now', $tz);
        $dayOfWeek = (int)$parsedDate->format('w');

        $where = ["c.status = 'active'"];
        $params = [$dayOfWeek];

        if ($courtType !== '') {
            $where[] = 'c.court_type = ?';
            $params[] = $courtType;
        }
        if (!empty($locationTerms)) {
            $locParts = [];
            foreach ($locationTerms as $term) {
                $like = '%' . $term . '%';
                $locParts[] = '(c.province LIKE ? OR c.district LIKE ? OR c.court_name LIKE ? OR c.address_line LIKE ?)';
                array_push($params, $like, $like, $like, $like);
            }
            $where[] = '(' . implode(' OR ', $locParts) . ')';
        }
        if ($maxPrice !== null && $maxPrice > 0) {
            $where[] = 'LEAST(c.price_per_hour, COALESCE(pr.min_price, c.price_per_hour)) <= ?';
            $params[] = $maxPrice;
        }

        $orderBy = $sortCheapest
            ? 'price_from ASC, c.price_per_hour ASC, c.court_name ASC'
            : 'c.court_id ASC';

        $sql = "
            SELECT
                c.court_id,
                c.court_name,
                c.court_type,
                c.address_line,
                c.district,
                c.province,
                c.price_per_hour,
                c.image_url,
                c.description,
                LEAST(c.price_per_hour, COALESCE(pr.min_price, c.price_per_hour)) AS price_from,
                GREATEST(c.price_per_hour, COALESCE(pr.max_price, c.price_per_hour)) AS price_to,
                h.opens_at,
                h.closes_at,
                COALESCE(h.is_closed, 0) AS is_closed
            FROM courts c
            LEFT JOIN court_operating_hours h
                ON h.court_id = c.court_id AND h.day_of_week = ?
            LEFT JOIN (
                SELECT court_id, MIN(price_per_hour) AS min_price, MAX(price_per_hour) AS max_price
                FROM court_pricing_rules
                WHERE is_active = 1
                GROUP BY court_id
            ) pr ON pr.court_id = c.court_id
            WHERE " . implode(' AND ', $where) . "
            ORDER BY {$orderBy}
            LIMIT ?
        ";

        $params[] = max(1, min(10, $limit));

        try {
            $stmt = $this->pdo->prepare($sql);
            foreach ($params as $idx => $val) {
                $stmt->bindValue($idx + 1, $val, is_int($val) ? PDO::PARAM_INT : PDO::PARAM_STR);
            }
            $stmt->execute();
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Throwable $e) {
            error_log('[SportHub ChatAdvisorService::runCourtQuery] ' . $e->getMessage());
            return [];
        }

        $now = new DateTimeImmutable('now', $tz);
        $nowSql = $now->format('Y-m-d H:i:s');
        $busyStmt = $this->pdo->prepare(
            "SELECT start_time, end_time
             FROM bookings
             WHERE court_id = ?
               AND status IN ('confirmed', 'checked_in', 'pending')
               AND (status <> 'pending' OR expires_at > ?)
               AND start_time < ?
               AND end_time > ?"
        );

        $results = [];
        foreach ($rows as $row) {
            $courtId = (int)$row['court_id'];
            $isClosed = ((int)($row['is_closed'] ?? 0) === 1) || empty($row['opens_at']) || empty($row['closes_at']);
            $opensAt = $isClosed ? null : substr((string)$row['opens_at'], 0, 5);
            $closesAt = $isClosed ? null : substr((string)$row['closes_at'], 0, 5);
            $freeSlots = [];

            if (!$isClosed) {
                $slotStart = new DateTimeImmutable($targetDate . ' ' . $row['opens_at'], $tz);
                $slotClose = new DateTimeImmutable($targetDate . ' ' . $row['closes_at'], $tz);
                try {
                    $busyStmt->execute([$courtId, $nowSql, $slotClose->format('Y-m-d H:i:s'), $slotStart->format('Y-m-d H:i:s')]);
                    $busyRows = $busyStmt->fetchAll(PDO::FETCH_ASSOC);
                } catch (Throwable) {
                    $busyRows = [];
                }
                while ($slotStart->modify('+1 hour') <= $slotClose) {
                    $slotEnd = $slotStart->modify('+1 hour');
                    if ($slotStart > $now) {
                        $sStr = $slotStart->format('Y-m-d H:i:s');
                        $eStr = $slotEnd->format('Y-m-d H:i:s');
                        $conflict = false;
                        foreach ($busyRows as $b) {
                            if ($b['start_time'] < $eStr && $b['end_time'] > $sStr) {
                                $conflict = true;
                                break;
                            }
                        }
                        if (!$conflict) {
                            $freeSlots[] = $slotStart->format('H:i') . '–' . $slotEnd->format('H:i');
                        }
                    }
                    $slotStart = $slotStart->modify('+1 hour');
                }
            }

            $results[] = [
                'court_id' => $courtId,
                'court_name' => (string)$row['court_name'],
                'court_type' => (string)$row['court_type'],
                'address_line' => (string)$row['address_line'],
                'district' => (string)($row['district'] ?? ''),
                'province' => (string)($row['province'] ?? ''),
                'price_per_hour' => (float)$row['price_per_hour'],
                'price_from' => (float)$row['price_from'],
                'price_to' => (float)$row['price_to'],
                'opens_at' => $opensAt,
                'closes_at' => $closesAt,
                'is_closed' => $isClosed,
                'target_date' => $targetDate,
                'free_slots_count' => count($freeSlots),
                'sample_free_slots' => array_slice($freeSlots, 0, 4),
                'image_url' => (string)($row['image_url'] ?? ''),
            ];
        }

        return $results;
    }

    private function formatContextBlock(
        array $analysis,
        array $products,
        array $courts,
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
            $lines[] = "\n[SẢN PHẨM PHÙ HỢP ĐANG CÓ TRÊN SPORTHUB — CHỈ CHỌN TỪ ĐÂY]";
            foreach ($products as $idx => $p) {
                $price = number_format((float)$p['price'], 0, ',', '.') . 'đ';
                $discount = $p['discount_percent'] > 0 ? " (giảm {$p['discount_percent']}%)" : '';
                $stock = $p['stock'] > 0 ? 'Sẵn kho' : 'Tạm hết';
                $rawDesc = trim((string)($p['short_description'] ?? ''));
                $isBoilerplate = str_contains($rawDesc, 'chính hãng phân phối tại SportHub');
                $desc = ($rawDesc !== '' && !$isBoilerplate) ? " — {$rawDesc}" : '';
                $lines[] = ($idx + 1) . ". {$p['name']} | {$p['brand_name']} | {$price}{$discount} | {$stock}{$desc}";
            }
            $lines[] = '(Thẻ sản phẩm bấm được đã hiển thị sẵn ngay bên dưới — chỉ cần nêu gọn lý do chọn từng mẫu.)';
        }

        if (!empty($courts)) {
            $dateLabel = (string)($analysis['court_filters']['target_date_label'] ?? 'hôm nay');
            $cm = $analysis['court_match_meta'] ?? [];
            $locLabel = (string)($analysis['court_filters']['location_label'] ?? '');
            $sportTxt = (string)($analysis['court_filters']['court_type'] ?? '');
            $lines[] = "\n[CỤM SÂN THỂ THAO THỰC TẾ TRÊN SPORTHUB — HÃY CHỈ GỢI Ý TỪ DANH SÁCH NÀY]";
            if (!empty($cm['relaxed_location']) && $locLabel !== '') {
                $lines[] = "- LƯU Ý QUAN TRỌNG: Hiện chưa có cụm sân {$sportTxt} đúng tại khu vực '{$locLabel}'. Hãy nói rõ với khách rằng chưa có sân đúng khu vực đó và gợi ý các cụm sân gần/khác bên dưới:";
            }
            foreach ($courts as $idx => $c) {
                $pFrom = number_format((float)$c['price_from'], 0, ',', '.') . 'đ';
                $pTo = number_format((float)$c['price_to'], 0, ',', '.') . 'đ';
                $priceTxt = ((float)$c['price_from'] < (float)$c['price_to']) ? "{$pFrom}–{$pTo}/giờ" : "{$pFrom}/giờ";
                $hoursTxt = !empty($c['is_closed']) ? "Nghỉ {$dateLabel}" : "Mở cửa {$c['opens_at']}–{$c['closes_at']}";
                $slotsTxt = !empty($c['is_closed'])
                    ? 'Không có slot'
                    : ((int)$c['free_slots_count'] > 0
                        ? "Còn {$c['free_slots_count']} slot trống {$dateLabel} (VD: " . implode(', ', $c['sample_free_slots']) . ')'
                        : "Hết slot trống {$dateLabel}");
                $lines[] = ($idx + 1) . ". {$c['court_name']} | Môn: {$c['court_type']} | Địa chỉ: {$c['address_line']} ({$c['district']}, {$c['province']}) | Giá: {$priceTxt} | {$hoursTxt} | {$slotsTxt}";
            }
            $policy = BookingFinance::policy();
            $lines[] = '- Chính sách hủy sân: ' . $policy['description'];
            $lines[] = '(Lưu ý: Giao diện chat sẽ tự động hiển thị thẻ cụm sân bấm được để khách đặt sân trực tiếp ngay dưới câu trả lời.)';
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

        if (!empty($analysis['is_policy_question']) || !empty($analysis['wants_court_policy'])) {
            $policy = BookingFinance::policy();
            $lines[] = "\n[CHÍNH SÁCH CHÍNH THỨC CỦA SPORTHUB — BÁM SÁT CHÍNH XÁC]";
            $lines[] = '- Đổi trả & Hoàn tiền sản phẩm: Hỗ trợ đổi size hoặc đổi trả lỗi nhà sản xuất trong 30 ngày kể từ khi nhận hàng (sản phẩm còn nguyên tem mác, hộp/túi, chưa sử dụng ngoài sân). Khách gửi yêu cầu trực tiếp tại mục Đơn hàng của tôi (Admin kiểm duyệt và chi hoàn qua VNPay hoặc chuyển khoản ngân hàng).';
            $lines[] = '- Bảo hành chính hãng: 3–6 tháng tùy hãng đối với lỗi kỹ thuật từ nhà sản xuất; không bảo hành vợt gãy do va chạm mạnh hoặc căng cước vượt mức khuyến nghị.';
            $lines[] = '- Vận chuyển & O2O: Freeship toàn quốc đơn từ 1.000.000đ; giao tiêu chuẩn 2–4 ngày, giao nhanh 24H/2H nội thành TP.HCM & Hà Nội; nhận tại cửa hàng 2H (0đ) có đan cước & dán mặt vợt miễn phí công.';
            $lines[] = '- Thanh toán: COD (kiểm tra ngoại quan), VNPay, chuyển khoản QR; hỗ trợ trả góp 0% cho đơn từ 3.000.000đ.';
            $lines[] = '- Tra cứu đơn hàng: Mở mục Tra cứu đơn trên thanh menu, nhập mã đơn (#ZS...) kèm Email/SĐT; hoặc xem chi tiết trong Đơn hàng của tôi.';
            $lines[] = "- Hủy lịch & hoàn tiền đặt sân: Hủy trước >= {$policy['full_refund_hours']} giờ hoàn 100%; trước {$policy['partial_refund_hours']} đến dưới {$policy['full_refund_hours']} giờ hoàn {$policy['partial_refund_percent']}%; muộn hơn {$policy['partial_refund_hours']} giờ không hoàn. Thực hiện tại mục Lịch đặt sân của tôi, mọi khoản hoàn đều qua Admin kiểm duyệt & chi hoàn.";
        }

        return implode("\n", $lines);
    }

    /**
     * @return string[]
     */
    private function buildQuickReplies(array $analysis, array $products, array $courts = []): array
    {
        $sport = $analysis['sport_label'] ?? '';

        if (!empty($courts) || !empty($analysis['wants_court'])) {
            return [
                'Sân cầu lông giá rẻ nhất',
                'Sân Pickleball TP.HCM',
                'Chính sách hủy & hoàn tiền',
            ];
        }

        if ($sport === 'Cầu lông') {
            return [
                'Chọn mức căng cước',
                'Giày cầu lông bám sân',
                'Mã giảm giá & nhận 2H',
            ];
        }
        if ($sport === 'Bóng bàn') {
            return [
                'Mặt vợt cho người mới',
                'Dán mặt vợt miễn phí?',
                'Mã giảm giá hiện có',
            ];
        }
        if ($sport === 'Pickleball') {
            return [
                'Lõi 16mm vs 14mm',
                'Giày chống lật cổ chân',
                'Mã giảm giá Pickleball',
            ];
        }
        if ($sport === 'Tennis') {
            return [
                'So sánh Wilson & Babolat',
                'Người mới chọn mấy gram?',
                'Đan cước & nhận 2H',
            ];
        }
        if ($sport === 'Giày thể thao & Chạy bộ') {
            return [
                'Chọn size chân bè ngang',
                'Giày chạy bộ đánh cầu?',
                'Đổi size trong 30 ngày',
            ];
        }
        if (!empty($analysis['wants_voucher'])) {
            return [
                'Vợt cầu lông 4U tầm 2tr',
                'Vợt Pickleball carbon',
                'Cửa hàng nhận 2H',
            ];
        }
        if (!empty($products)) {
            return [
                'So sánh Yonex & Victor',
                'Mã giảm giá áp dụng',
                'Đổi trả & nhận 2H',
            ];
        }

        return [
            'Vợt cầu lông 4U tầm 2tr',
            'Sân Pickleball TP.HCM',
            'Giày bám sân chân bè',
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
