-- MySQL dump 10.13  Distrib 8.0.46, for Linux (x86_64)
--
-- Host: localhost    Database: zosan_community
-- ------------------------------------------------------
-- Server version	8.0.46

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `bookings`
--

DROP TABLE IF EXISTS `bookings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `bookings` (
  `booking_id` int unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int unsigned NOT NULL,
  `court_id` int unsigned NOT NULL,
  `start_time` datetime NOT NULL,
  `end_time` datetime NOT NULL,
  `status` enum('pending','confirmed','checked_in','completed','cancelled','no_show') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `qr_code_hash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`booking_id`),
  KEY `idx_booking_user` (`user_id`),
  KEY `idx_booking_court_time` (`court_id`,`start_time`,`end_time`),
  KEY `idx_booking_status` (`status`),
  KEY `idx_booking_start` (`start_time`),
  CONSTRAINT `fk_booking_court` FOREIGN KEY (`court_id`) REFERENCES `courts` (`court_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_booking_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `bookings`
--

LOCK TABLES `bookings` WRITE;
/*!40000 ALTER TABLE `bookings` DISABLE KEYS */;
/*!40000 ALTER TABLE `bookings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `brands`
--

DROP TABLE IF EXISTS `brands`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `brands` (
  `brand_id` int unsigned NOT NULL AUTO_INCREMENT,
  `brand_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `brand_slug` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `logo_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `website_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`brand_id`),
  UNIQUE KEY `uq_brand_name` (`brand_name`),
  UNIQUE KEY `uq_brand_slug` (`brand_slug`),
  KEY `idx_brand_active` (`is_active`)
) ENGINE=InnoDB AUTO_INCREMENT=114 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `brands`
--

LOCK TABLES `brands` WRITE;
/*!40000 ALTER TABLE `brands` DISABLE KEYS */;
INSERT INTO `brands` VALUES (1,'Adidas','adidas','Thương hiệu thể thao toàn cầu, nổi bật với giày chạy bộ, giày training và phụ kiện thể thao.','/uploads/brands/adidas.png','https://www.adidas.com',1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(2,'Nike','nike','Thương hiệu thể thao quốc tế với các dòng giày chạy bộ và lifestyle.','/uploads/brands/nike.png','https://www.nike.com',1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(3,'Yonex','yonex','Thương hiệu chuyên dụng cho cầu lông, nổi tiếng với vợt, giày và phụ kiện.','/uploads/brands/yonex.png','https://www.yonex.com',1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(4,'Victor','victor','Thương hiệu thể thao chuyên về cầu lông và các sản phẩm thi đấu.','/uploads/brands/victor.png','https://www.victorsport.com',1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(5,'Li-Ning','li-ning','Thương hiệu thể thao Trung Quốc với nhiều sản phẩm cầu lông và training.','/uploads/brands/li-ning.png','https://www.li-ning.com',1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(107,'VNB','vnb','','','',1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(108,'Kumpoo','kumpoo','','','',1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(109,'FELET','felet','','','',1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(110,'Taro','taro','','','',1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(111,'Hundred','hundred','','','',1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(112,'Apacs','apacs','','','',1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(113,'Forza','forza','','','',1,'2026-09-24 08:37:55','2026-09-24 08:37:55');
/*!40000 ALTER TABLE `brands` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `cart_items`
--

DROP TABLE IF EXISTS `cart_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cart_items` (
  `cart_item_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `cart_id` bigint unsigned NOT NULL,
  `variant_id` int unsigned NOT NULL,
  `quantity` int NOT NULL DEFAULT '1',
  `unit_price` decimal(12,2) NOT NULL,
  `added_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`cart_item_id`),
  UNIQUE KEY `uq_cart_variant` (`cart_id`,`variant_id`),
  KEY `idx_cart_item_cart` (`cart_id`),
  KEY `idx_cart_item_variant` (`variant_id`),
  CONSTRAINT `fk_cart_item_cart` FOREIGN KEY (`cart_id`) REFERENCES `carts` (`cart_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cart_item_variant` FOREIGN KEY (`variant_id`) REFERENCES `product_variants` (`variant_id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_cart_item_quantity` CHECK ((`quantity` > 0))
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cart_items`
--

LOCK TABLES `cart_items` WRITE;
/*!40000 ALTER TABLE `cart_items` DISABLE KEYS */;
INSERT INTO `cart_items` VALUES (1,1,1,1,4990000.00,'2026-09-03 09:45:12','2026-10-05 09:07:50'),(2,1,20,1,4590000.00,'2026-09-03 09:50:50','2026-09-03 09:50:50'),(3,1,14,1,5190000.00,'2026-09-03 10:03:13','2026-10-05 09:07:55'),(4,1,2,1,4990000.00,'2026-09-03 13:07:25','2026-09-03 13:07:25'),(5,1,132,1,1500000.00,'2026-10-05 09:07:19','2026-10-05 09:07:19');
/*!40000 ALTER TABLE `cart_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `carts`
--

DROP TABLE IF EXISTS `carts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `carts` (
  `cart_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int unsigned NOT NULL,
  `status` enum('active','converted','abandoned') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
  `currency` char(3) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'VND',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`cart_id`),
  KEY `idx_cart_user` (`user_id`),
  KEY `idx_cart_status` (`status`),
  KEY `idx_cart_user_status` (`user_id`,`status`),
  CONSTRAINT `fk_cart_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `carts`
--

LOCK TABLES `carts` WRITE;
/*!40000 ALTER TABLE `carts` DISABLE KEYS */;
INSERT INTO `carts` VALUES (1,1,'converted','VND','2026-09-03 09:41:42','2026-10-05 09:21:02'),(2,1,'converted','VND','2026-10-05 09:21:02','2026-10-05 09:44:00'),(3,1,'converted','VND','2026-10-05 09:44:00','2026-10-10 18:50:02'),(4,1,'converted','VND','2026-10-10 18:50:02','2026-10-10 18:50:48'),(5,1,'converted','VND','2026-10-10 18:50:48','2026-10-10 19:04:44'),(6,1,'converted','VND','2026-10-10 19:04:44','2026-10-10 19:07:24'),(7,1,'active','VND','2026-10-10 19:07:24','2026-10-10 19:07:24');
/*!40000 ALTER TABLE `carts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `categories`
--

DROP TABLE IF EXISTS `categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `categories` (
  `category_id` int unsigned NOT NULL AUTO_INCREMENT,
  `parent_category_id` int unsigned DEFAULT NULL,
  `category_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `category_slug` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `image_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sort_order` int NOT NULL DEFAULT '0',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`category_id`),
  UNIQUE KEY `uq_category_slug` (`category_slug`),
  KEY `idx_category_parent` (`parent_category_id`),
  KEY `idx_category_active` (`is_active`),
  CONSTRAINT `fk_category_parent` FOREIGN KEY (`parent_category_id`) REFERENCES `categories` (`category_id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=100 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `categories`
--

LOCK TABLES `categories` WRITE;
/*!40000 ALTER TABLE `categories` DISABLE KEYS */;
INSERT INTO `categories` VALUES (1,NULL,'Giày thể thao','giay-the-thao','Các dòng giày chạy bộ, training và thể thao đa năng.','/uploads/categories/giay-the-thao.jpg',1,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(2,NULL,'Cầu lông','cau-long','Dụng cụ và phụ kiện dành cho người chơi cầu lông.','/uploads/categories/cau-long.jpg',2,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(3,NULL,'Vợt cầu lông','vot-cau-long','Vợt cầu lông chính hãng dành cho người mới đến vận động viên.','/uploads/categories/vot-cau-long.jpg',1,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(4,NULL,'Giày cầu lông','giay-cau-long','Giày cầu lông hỗ trợ độ bám, ổn định và di chuyển.','/uploads/categories/giay-cau-long.jpg',2,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(5,NULL,'Phụ kiện thể thao','phu-kien-the-thao','Tất, băng cổ tay, túi và các phụ kiện thể thao.','/uploads/categories/phu-kien-the-thao.jpg',3,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(6,NULL,'Chạy bộ','chay-bo','Giày và phụ kiện dành cho chạy bộ.','/uploads/categories/chay-bo.jpg',4,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(7,NULL,'Training','training','Trang phục và dụng cụ phục vụ tập luyện.','/uploads/categories/training.jpg',5,1,'2026-09-03 05:22:58','2026-09-03 05:22:58');
/*!40000 ALTER TABLE `categories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `coach_profiles`
--

DROP TABLE IF EXISTS `coach_profiles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `coach_profiles` (
  `coach_id` int unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int unsigned NOT NULL,
  `specialty` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bio_description` text COLLATE utf8mb4_unicode_ci,
  `rating_score` decimal(2,1) NOT NULL DEFAULT '0.0',
  `is_verified` tinyint(1) NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`coach_id`),
  UNIQUE KEY `uq_coach_user` (`user_id`),
  KEY `idx_coach_specialty` (`specialty`),
  KEY `idx_coach_rating` (`rating_score`),
  KEY `idx_coach_verified` (`is_verified`),
  CONSTRAINT `fk_coach_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `coach_profiles`
--

LOCK TABLES `coach_profiles` WRITE;
/*!40000 ALTER TABLE `coach_profiles` DISABLE KEYS */;
/*!40000 ALTER TABLE `coach_profiles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `coupon_products`
--

DROP TABLE IF EXISTS `coupon_products`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `coupon_products` (
  `coupon_id` int unsigned NOT NULL,
  `product_id` int unsigned NOT NULL,
  PRIMARY KEY (`coupon_id`,`product_id`),
  KEY `fk_coupon_product_product` (`product_id`),
  CONSTRAINT `fk_coupon_product_coupon` FOREIGN KEY (`coupon_id`) REFERENCES `coupons` (`coupon_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_coupon_product_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`product_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `coupon_products`
--

LOCK TABLES `coupon_products` WRITE;
/*!40000 ALTER TABLE `coupon_products` DISABLE KEYS */;
/*!40000 ALTER TABLE `coupon_products` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `coupons`
--

DROP TABLE IF EXISTS `coupons`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `coupons` (
  `coupon_id` int unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `coupon_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `discount_type` enum('percentage','fixed') COLLATE utf8mb4_unicode_ci NOT NULL,
  `discount_value` decimal(12,2) NOT NULL DEFAULT '0.00',
  `maximum_discount` decimal(12,2) DEFAULT NULL,
  `minimum_order_amount` decimal(12,2) DEFAULT NULL,
  `usage_limit` int DEFAULT NULL,
  `usage_limit_per_user` int DEFAULT NULL,
  `used_count` int NOT NULL DEFAULT '0',
  `starts_at` datetime DEFAULT NULL,
  `expires_at` datetime DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`coupon_id`),
  UNIQUE KEY `uq_coupon_code` (`code`),
  KEY `idx_coupon_active` (`is_active`),
  KEY `idx_coupon_dates` (`starts_at`,`expires_at`),
  CONSTRAINT `chk_coupon_discount` CHECK ((`discount_value` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `coupons`
--

LOCK TABLES `coupons` WRITE;
/*!40000 ALTER TABLE `coupons` DISABLE KEYS */;
/*!40000 ALTER TABLE `coupons` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `course_enrollments`
--

DROP TABLE IF EXISTS `course_enrollments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `course_enrollments` (
  `enrollment_id` int unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int unsigned NOT NULL,
  `course_id` int unsigned NOT NULL,
  `remaining_sessions` int NOT NULL,
  `linked_order_id` bigint unsigned DEFAULT NULL,
  `status` enum('active','completed','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`enrollment_id`),
  KEY `idx_enrollment_user` (`user_id`),
  KEY `idx_enrollment_course` (`course_id`),
  KEY `idx_enrollment_order` (`linked_order_id`),
  KEY `idx_enrollment_status` (`status`),
  CONSTRAINT `fk_enrollment_course` FOREIGN KEY (`course_id`) REFERENCES `courses` (`course_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_enrollment_order` FOREIGN KEY (`linked_order_id`) REFERENCES `orders` (`order_id`) ON DELETE SET NULL,
  CONSTRAINT `fk_enrollment_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `course_enrollments`
--

LOCK TABLES `course_enrollments` WRITE;
/*!40000 ALTER TABLE `course_enrollments` DISABLE KEYS */;
/*!40000 ALTER TABLE `course_enrollments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `courses`
--

DROP TABLE IF EXISTS `courses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `courses` (
  `course_id` int unsigned NOT NULL AUTO_INCREMENT,
  `coach_id` int unsigned NOT NULL,
  `course_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `total_sessions` int NOT NULL,
  `price` decimal(10,2) NOT NULL,
  `status` enum('draft','active','inactive','completed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`course_id`),
  KEY `idx_course_coach` (`coach_id`),
  KEY `idx_course_status` (`status`),
  CONSTRAINT `fk_course_coach` FOREIGN KEY (`coach_id`) REFERENCES `coach_profiles` (`coach_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `courses`
--

LOCK TABLES `courses` WRITE;
/*!40000 ALTER TABLE `courses` DISABLE KEYS */;
/*!40000 ALTER TABLE `courses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `courts`
--

DROP TABLE IF EXISTS `courts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `courts` (
  `court_id` int unsigned NOT NULL AUTO_INCREMENT,
  `court_type` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `price_per_hour` decimal(10,2) NOT NULL,
  `iot_device_id` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`court_id`),
  UNIQUE KEY `uq_court_iot_device` (`iot_device_id`),
  KEY `idx_court_type` (`court_type`),
  KEY `idx_court_price` (`price_per_hour`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `courts`
--

LOCK TABLES `courts` WRITE;
/*!40000 ALTER TABLE `courts` DISABLE KEYS */;
/*!40000 ALTER TABLE `courts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `inventory_locations`
--

DROP TABLE IF EXISTS `inventory_locations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `inventory_locations` (
  `location_id` int unsigned NOT NULL AUTO_INCREMENT,
  `location_code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `location_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `address` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`location_id`),
  UNIQUE KEY `uq_location_code` (`location_code`),
  KEY `idx_location_active` (`is_active`)
) ENGINE=InnoDB AUTO_INCREMENT=21 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_locations`
--

LOCK TABLES `inventory_locations` WRITE;
/*!40000 ALTER TABLE `inventory_locations` DISABLE KEYS */;
INSERT INTO `inventory_locations` VALUES (1,'CM','Kho Cà Mau','Cà Mau, Việt Nam',1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(2,'HCM','Kho TP. Hồ Chí Minh','TP. Hồ Chí Minh, Việt Nam',1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(3,'HN','Kho Hà Nội','Hà Nội, Việt Nam',1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(20,'ZOSAN-MAIN','Kho ZoSan Demo',NULL,1,'2026-09-24 08:37:55','2026-09-24 08:37:55');
/*!40000 ALTER TABLE `inventory_locations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `inventory_movements`
--

DROP TABLE IF EXISTS `inventory_movements`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `inventory_movements` (
  `movement_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `variant_id` int unsigned NOT NULL,
  `location_id` int unsigned NOT NULL,
  `movement_type` enum('purchase','sale','return','adjustment','reservation','release','cancel') COLLATE utf8mb4_unicode_ci NOT NULL,
  `quantity` int NOT NULL,
  `stock_before` int NOT NULL,
  `stock_after` int NOT NULL,
  `reference_type` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reference_id` bigint unsigned DEFAULT NULL,
  `note` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_by` int unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`movement_id`),
  KEY `idx_movement_variant` (`variant_id`),
  KEY `idx_movement_location` (`location_id`),
  KEY `idx_movement_reference` (`reference_type`,`reference_id`),
  KEY `idx_movement_created` (`created_at`),
  KEY `fk_movement_created_by` (`created_by`),
  CONSTRAINT `fk_movement_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`user_id`) ON DELETE SET NULL,
  CONSTRAINT `fk_movement_location` FOREIGN KEY (`location_id`) REFERENCES `inventory_locations` (`location_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_movement_variant` FOREIGN KEY (`variant_id`) REFERENCES `product_variants` (`variant_id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=1009 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_movements`
--

LOCK TABLES `inventory_movements` WRITE;
/*!40000 ALTER TABLE `inventory_movements` DISABLE KEYS */;
INSERT INTO `inventory_movements` VALUES (1,1,1,'purchase',15,0,15,'seed',1,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(2,1,2,'purchase',10,0,10,'seed',1,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(3,2,1,'purchase',20,0,20,'seed',1,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(4,2,2,'purchase',15,0,15,'seed',1,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(5,3,1,'purchase',18,0,18,'seed',1,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(6,3,2,'purchase',12,0,12,'seed',1,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(7,4,1,'purchase',8,0,8,'seed',1,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(8,4,2,'purchase',6,0,6,'seed',1,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(9,5,1,'purchase',10,0,10,'seed',1,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(10,6,1,'purchase',12,0,12,'seed',2,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(11,6,2,'purchase',8,0,8,'seed',2,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(12,7,1,'purchase',16,0,16,'seed',2,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(13,7,2,'purchase',11,0,11,'seed',2,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(14,8,1,'purchase',14,0,14,'seed',2,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(15,8,2,'purchase',9,0,9,'seed',2,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(16,9,1,'purchase',7,0,7,'seed',2,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(17,10,1,'purchase',10,0,10,'seed',3,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(18,10,2,'purchase',8,0,8,'seed',3,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(19,11,1,'purchase',18,0,18,'seed',3,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(20,11,2,'purchase',10,0,10,'seed',3,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(21,12,1,'purchase',15,0,15,'seed',3,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(22,12,2,'purchase',9,0,9,'seed',3,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(23,13,1,'purchase',8,0,8,'seed',3,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(24,14,1,'purchase',6,0,6,'seed',4,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(25,14,2,'purchase',5,0,5,'seed',4,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(26,15,1,'purchase',9,0,9,'seed',4,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(27,15,2,'purchase',6,0,6,'seed',4,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(28,16,1,'purchase',7,0,7,'seed',4,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(29,17,1,'purchase',8,0,8,'seed',5,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(30,17,2,'purchase',6,0,6,'seed',5,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(31,18,1,'purchase',10,0,10,'seed',5,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(32,18,2,'purchase',7,0,7,'seed',5,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(33,19,1,'purchase',6,0,6,'seed',5,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(34,20,1,'purchase',7,0,7,'seed',6,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(35,20,2,'purchase',5,0,5,'seed',6,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(36,21,1,'purchase',8,0,8,'seed',6,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(37,21,2,'purchase',6,0,6,'seed',6,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(38,22,1,'purchase',5,0,5,'seed',6,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(39,23,1,'purchase',12,0,12,'seed',7,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(40,23,2,'purchase',8,0,8,'seed',7,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(41,24,1,'purchase',18,0,18,'seed',7,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(42,24,2,'purchase',12,0,12,'seed',7,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(43,25,1,'purchase',15,0,15,'seed',7,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(44,25,2,'purchase',10,0,10,'seed',7,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(45,26,1,'purchase',9,0,9,'seed',7,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(46,27,1,'purchase',10,0,10,'seed',8,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(47,27,2,'purchase',7,0,7,'seed',8,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(48,28,1,'purchase',15,0,15,'seed',8,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(49,28,2,'purchase',9,0,9,'seed',8,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(50,29,1,'purchase',12,0,12,'seed',8,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(51,29,2,'purchase',8,0,8,'seed',8,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(52,30,1,'purchase',6,0,6,'seed',8,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(53,31,1,'purchase',30,0,30,'seed',9,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(54,31,2,'purchase',20,0,20,'seed',9,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(55,32,1,'purchase',25,0,25,'seed',9,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(56,32,2,'purchase',18,0,18,'seed',9,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(57,33,1,'purchase',22,0,22,'seed',9,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(58,33,2,'purchase',15,0,15,'seed',9,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(59,34,1,'purchase',15,0,15,'seed',9,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(60,35,1,'purchase',7,0,7,'seed',10,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(61,35,2,'purchase',5,0,5,'seed',10,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(62,36,1,'purchase',9,0,9,'seed',10,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(63,36,2,'purchase',6,0,6,'seed',10,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(64,37,1,'purchase',6,0,6,'seed',10,'Seed tồn kho ban đầu',NULL,'2026-09-03 05:22:58'),(1000,130,20,'sale',-1,26,25,'order',5,'Bán hàng - đơn ZS202610053693',1,'2026-10-05 09:44:00'),(1001,132,1,'sale',-1,107,106,'order',5,'Bán hàng - đơn ZS202610053693',1,'2026-10-05 09:44:00'),(1002,131,1,'sale',-1,52,51,'order',6,'Bán hàng - đơn ZS202610053066',1,'2026-10-05 09:45:48'),(1003,133,1,'sale',-1,93,92,'order',6,'Bán hàng - đơn ZS202610053066',1,'2026-10-05 09:45:48'),(1004,132,1,'sale',-1,106,105,'order',7,'Bán hàng - đơn ZS202610058776',1,'2026-10-05 09:56:09'),(1005,129,20,'sale',-1,79,78,'order',8,'Bán hàng - đơn ZS202610105841',1,'2026-10-10 18:50:02'),(1006,132,1,'sale',-1,105,104,'order',9,'Bán hàng - đơn ZS202610108910',1,'2026-10-10 18:50:48'),(1007,132,1,'sale',-1,104,103,'order',10,'Bán hàng - đơn ZS202610108446',1,'2026-10-10 19:04:44'),(1008,132,1,'sale',-1,103,102,'order',11,'Bán hàng - đơn ZS202610105777',1,'2026-10-10 19:07:24');
/*!40000 ALTER TABLE `inventory_movements` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `order_coupon_usages`
--

DROP TABLE IF EXISTS `order_coupon_usages`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `order_coupon_usages` (
  `usage_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `coupon_id` int unsigned NOT NULL,
  `order_id` bigint unsigned NOT NULL,
  `user_id` int unsigned NOT NULL,
  `discount_amount` decimal(12,2) NOT NULL DEFAULT '0.00',
  `used_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`usage_id`),
  UNIQUE KEY `uq_coupon_order` (`coupon_id`,`order_id`),
  KEY `idx_coupon_usage_user` (`user_id`),
  KEY `idx_coupon_usage_coupon` (`coupon_id`),
  KEY `fk_coupon_usage_order` (`order_id`),
  CONSTRAINT `fk_coupon_usage_coupon` FOREIGN KEY (`coupon_id`) REFERENCES `coupons` (`coupon_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_coupon_usage_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`order_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_coupon_usage_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `order_coupon_usages`
--

LOCK TABLES `order_coupon_usages` WRITE;
/*!40000 ALTER TABLE `order_coupon_usages` DISABLE KEYS */;
/*!40000 ALTER TABLE `order_coupon_usages` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `order_items`
--

DROP TABLE IF EXISTS `order_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `order_items` (
  `order_item_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `order_id` bigint unsigned NOT NULL,
  `product_id` int unsigned NOT NULL,
  `variant_id` int unsigned NOT NULL,
  `product_name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `variant_name` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sku` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `image_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `unit_price` decimal(12,2) NOT NULL,
  `quantity` int NOT NULL,
  `discount_amount` decimal(12,2) NOT NULL DEFAULT '0.00',
  `subtotal_amount` decimal(12,2) NOT NULL,
  `total_amount` decimal(12,2) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`order_item_id`),
  KEY `idx_order_item_order` (`order_id`),
  KEY `idx_order_item_product` (`product_id`),
  KEY `idx_order_item_variant` (`variant_id`),
  CONSTRAINT `fk_order_item_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`order_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_order_item_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`product_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_order_item_variant` FOREIGN KEY (`variant_id`) REFERENCES `product_variants` (`variant_id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_order_item_quantity` CHECK ((`quantity` > 0))
) ENGINE=InnoDB AUTO_INCREMENT=30 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `order_items`
--

LOCK TABLES `order_items` WRITE;
/*!40000 ALTER TABLE `order_items` DISABLE KEYS */;
INSERT INTO `order_items` VALUES (16,4,1,1,'Adidas Adizero Adios Pro 4','White / Black - 40','ADP4-WB-40','/uploads/products/adidas-adizero-adios-pro-4/2.png',4990000.00,1,0.00,4990000.00,4990000.00,'2026-10-05 09:21:02'),(17,4,1,2,'Adidas Adizero Adios Pro 4','White / Black - 41','ADP4-WB-41','/uploads/products/adidas-adizero-adios-pro-4/2.png',4990000.00,1,0.00,4990000.00,4990000.00,'2026-10-05 09:21:02'),(18,4,4,14,'Yonex Astrox 100 ZZ','4U / G5','YON-AX100ZZ-4UG5','/uploads/products/yonex-astrox-100-zz/2.png',5190000.00,1,0.00,5190000.00,5190000.00,'2026-10-05 09:21:02'),(19,4,6,20,'Victor Thruster Ryuga II Pro','4U / G5','VIC-RYUGA2-4UG5','/uploads/products/victor-thruster-ryuga-ii-pro/2.png',4590000.00,1,0.00,4590000.00,4590000.00,'2026-10-05 09:21:02'),(20,4,198,132,'Vợt cầu lông Forza HT Power 30-V2 chính hãng','Mặc định','ZSN-45651CC15316','/uploads/products/vot-cau-long-forza-ht-power-30-v2-chinh-hang/2.png',1500000.00,1,0.00,1500000.00,1500000.00,'2026-10-05 09:21:02'),(21,5,196,130,'Vợt cầu lông Forza Precision TI-X1 chính hãng','Mặc định','ZSN-52016354D697','/uploads/products/vot-cau-long-forza-precision-ti-x1-chinh-hang/2.png',1450000.00,1,0.00,1450000.00,1450000.00,'2026-10-05 09:44:00'),(22,5,198,132,'Vợt cầu lông Forza HT Power 30-V2 chính hãng','Mặc định','ZSN-45651CC15316','/uploads/products/vot-cau-long-forza-ht-power-30-v2-chinh-hang/2.png',1500000.00,1,0.00,1500000.00,1500000.00,'2026-10-05 09:44:00'),(23,6,197,131,'Vợt cầu lông Forza Precision 72F chính hãng','Mặc định','ZSN-E1722195884F','/uploads/products/vot-cau-long-forza-precision-72f-chinh-hang/2.png',1500000.00,1,0.00,1500000.00,1500000.00,'2026-10-05 09:45:48'),(24,6,199,133,'Vợt cầu lông Forza Precision TI-X5 chính hãng','Mặc định','ZSN-FA23E01FEC75','/uploads/products/vot-cau-long-forza-precision-ti-x5-chinh-hang/2.png',1900000.00,1,0.00,1900000.00,1900000.00,'2026-10-05 09:45:48'),(25,7,198,132,'Vợt cầu lông Forza HT Power 30-V2 chính hãng','Mặc định','ZSN-45651CC15316','/uploads/products/vot-cau-long-forza-ht-power-30-v2-chinh-hang/2.png',1500000.00,1,0.00,1500000.00,1500000.00,'2026-10-05 09:56:09'),(26,8,195,129,'Vợt cầu lông Apacs Pro Commander 6.4 New chính hãng','Mặc định','ZSN-EA71AD0D93FA','/uploads/products/vot-cau-long-apacs-pro-commander-6-4-new-chinh-hang/2.png',1879000.00,1,0.00,1879000.00,1879000.00,'2026-10-10 18:50:02'),(27,9,198,132,'Vợt cầu lông Forza HT Power 30-V2 chính hãng','Mặc định','ZSN-45651CC15316','/uploads/products/vot-cau-long-forza-ht-power-30-v2-chinh-hang/2.png',1500000.00,1,0.00,1500000.00,1500000.00,'2026-10-10 18:50:48'),(28,10,198,132,'Vợt cầu lông Forza HT Power 30-V2 chính hãng','Mặc định','ZSN-45651CC15316','/uploads/products/vot-cau-long-forza-ht-power-30-v2-chinh-hang/2.png',1500000.00,1,0.00,1500000.00,1500000.00,'2026-10-10 19:04:44'),(29,11,198,132,'Vợt cầu lông Forza HT Power 30-V2 chính hãng','Mặc định','ZSN-45651CC15316','/uploads/products/vot-cau-long-forza-ht-power-30-v2-chinh-hang/2.png',1500000.00,1,0.00,1500000.00,1500000.00,'2026-10-10 19:07:24');
/*!40000 ALTER TABLE `order_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `orders`
--

DROP TABLE IF EXISTS `orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `orders` (
  `order_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `order_number` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_id` int unsigned NOT NULL,
  `address_id` int unsigned DEFAULT NULL,
  `order_type` enum('product','booking','mixed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'product',
  `status` enum('pending','confirmed','processing','packing','shipping','delivered','completed','cancelled','refunded','failed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `payment_status` enum('unpaid','pending','paid','partially_refunded','refunded','failed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'unpaid',
  `payment_method` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `fulfillment_status` enum('unfulfilled','processing','packed','shipped','delivered','returned') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'unfulfilled',
  `currency` char(3) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'VND',
  `subtotal_amount` decimal(12,2) NOT NULL DEFAULT '0.00',
  `discount_amount` decimal(12,2) NOT NULL DEFAULT '0.00',
  `shipping_fee` decimal(12,2) NOT NULL DEFAULT '0.00',
  `tax_amount` decimal(12,2) NOT NULL DEFAULT '0.00',
  `total_amount` decimal(12,2) NOT NULL DEFAULT '0.00',
  `paid_amount` decimal(12,2) NOT NULL DEFAULT '0.00',
  `refund_amount` decimal(12,2) NOT NULL DEFAULT '0.00',
  `coupon_code` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `linked_booking_id` int unsigned DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `shipping_recipient_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `shipping_phone` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `shipping_address_line` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `shipping_ward` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `shipping_district` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `shipping_province` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `shipping_postal_code` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `shipping_country` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Vietnam',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `confirmed_at` datetime DEFAULT NULL,
  `shipped_at` datetime DEFAULT NULL,
  `delivered_at` datetime DEFAULT NULL,
  `completed_at` datetime DEFAULT NULL,
  `cancelled_at` datetime DEFAULT NULL,
  PRIMARY KEY (`order_id`),
  UNIQUE KEY `uq_order_number` (`order_number`),
  KEY `idx_order_user` (`user_id`),
  KEY `idx_order_address` (`address_id`),
  KEY `idx_order_booking` (`linked_booking_id`),
  KEY `idx_order_type` (`order_type`),
  KEY `idx_order_status` (`status`),
  KEY `idx_order_payment_status` (`payment_status`),
  KEY `idx_order_created` (`created_at`),
  CONSTRAINT `fk_order_address` FOREIGN KEY (`address_id`) REFERENCES `user_addresses` (`address_id`) ON DELETE SET NULL,
  CONSTRAINT `fk_order_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `orders`
--

LOCK TABLES `orders` WRITE;
/*!40000 ALTER TABLE `orders` DISABLE KEYS */;
INSERT INTO `orders` VALUES (4,'ZS202610058289',1,NULL,'product','pending','unpaid',NULL,'unfulfilled','VND',21260000.00,0.00,0.00,0.00,21260000.00,0.00,0.00,NULL,NULL,'Giao hàng sau 18h','Đinh Lê Huy Hoàng','0945669525','58/21 Trương Văn Thành','Phường Tăng Nhơn Phú','Quận 9','TP. Thủ Đức',NULL,'Vietnam','2026-10-05 09:21:02','2026-10-05 09:21:02',NULL,NULL,NULL,NULL,NULL),(5,'ZS202610053693',1,NULL,'product','pending','unpaid',NULL,'unfulfilled','VND',2950000.00,0.00,0.00,0.00,2950000.00,0.00,0.00,NULL,NULL,'Giao hàng sau 18h','Đinh Lê Huy Hoàng','0945669525','58/21 Trương Văn Thành','Phường Tăng Nhơn Phú','Quận 9','TP. Thủ Đức',NULL,'Vietnam','2026-10-05 09:44:00','2026-10-05 09:44:00',NULL,NULL,NULL,NULL,NULL),(6,'ZS202610053066',1,NULL,'product','pending','unpaid',NULL,'unfulfilled','VND',3400000.00,0.00,0.00,0.00,3400000.00,0.00,0.00,NULL,NULL,'','Đinh Lê Huy Hoàng','0945669525','58/21 Trương Văn Thành','Phường Tăng Nhơn Phú','Quận 9','TP. Thủ Đức',NULL,'Vietnam','2026-10-05 09:45:48','2026-10-05 09:45:48',NULL,NULL,NULL,NULL,NULL),(7,'ZS202610058776',1,NULL,'product','pending','unpaid',NULL,'unfulfilled','VND',1500000.00,0.00,0.00,0.00,1500000.00,0.00,0.00,NULL,NULL,'','Đinh Lê Huy Hoàng','0945669525','58/21 Trương Văn Thành','Phường Tăng Nhơn Phú','Quận 9','TP. Thủ Đức',NULL,'Vietnam','2026-10-05 09:56:09','2026-10-05 09:56:09',NULL,NULL,NULL,NULL,NULL),(8,'ZS202610105841',1,NULL,'product','pending','pending','vnpay','unfulfilled','VND',1879000.00,0.00,0.00,0.00,1879000.00,0.00,0.00,NULL,NULL,'','Đinh Lê Huy Hoàng','0945669525','58/21 Trương Văn Thành','Phường Tăng Nhơn Phú','Quận 9','TP. Thủ Đức',NULL,'Vietnam','2026-10-10 18:50:02','2026-10-10 18:50:02',NULL,NULL,NULL,NULL,NULL),(9,'ZS202610108910',1,NULL,'product','pending','unpaid','vietqr','unfulfilled','VND',1500000.00,0.00,0.00,0.00,1500000.00,0.00,0.00,NULL,NULL,'','Đinh Lê Huy Hoàng','0945669525','58/21 Trương Văn Thành','Phường Tăng Nhơn Phú','Quận 9','TP. Thủ Đức',NULL,'Vietnam','2026-10-10 18:50:48','2026-10-10 18:50:48',NULL,NULL,NULL,NULL,NULL),(10,'ZS202610108446',1,NULL,'product','pending','unpaid','vietqr','unfulfilled','VND',1500000.00,0.00,0.00,0.00,1500000.00,0.00,0.00,NULL,NULL,'','Đinh Lê Huy Hoàng','0945669525','58/21 Trương Văn Thành','Phường Tăng Nhơn Phú','Quận 9','TP. Thủ Đức',NULL,'Vietnam','2026-10-10 19:04:44','2026-10-10 19:04:44',NULL,NULL,NULL,NULL,NULL),(11,'ZS202610105777',1,NULL,'product','pending','failed','vnpay','unfulfilled','VND',1500000.00,0.00,0.00,0.00,1500000.00,0.00,0.00,NULL,NULL,'','Đinh Lê Huy Hoàng','0945669525','58/21 Trương Văn Thành','Phường Tăng Nhơn Phú','Quận 9','TP. Thủ Đức',NULL,'Vietnam','2026-10-10 19:07:24','2026-10-10 19:10:31',NULL,NULL,NULL,NULL,NULL);
/*!40000 ALTER TABLE `orders` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `payment_transactions`
--

DROP TABLE IF EXISTS `payment_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `payment_transactions` (
  `transaction_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `order_id` bigint unsigned NOT NULL,
  `payment_method` enum('cod','bank_transfer','vnpay','vietqr','qr','momo','zalopay','apple_pay','other') COLLATE utf8mb4_unicode_ci NOT NULL,
  `transaction_code` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `provider_transaction_id` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `vnp_txn_ref` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `vnp_secure_hash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `amount` decimal(12,2) NOT NULL,
  `currency` char(3) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'VND',
  `status` enum('pending','processing','paid','success','failed','cancelled','refunded') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `gateway_response` json DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `paid_at` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`transaction_id`),
  KEY `idx_payment_order` (`order_id`),
  KEY `idx_payment_transaction` (`transaction_code`),
  KEY `idx_payment_provider` (`provider_transaction_id`),
  KEY `idx_payment_status` (`status`),
  KEY `idx_payment_vnp_ref` (`vnp_txn_ref`),
  CONSTRAINT `fk_payment_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`order_id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payment_transactions`
--

LOCK TABLES `payment_transactions` WRITE;
/*!40000 ALTER TABLE `payment_transactions` DISABLE KEYS */;
INSERT INTO `payment_transactions` VALUES (1,8,'vnpay','ORD8_c6ba07196856a76a15a36924',NULL,'ORD8_c6ba07196856a76a15a36924','2E45C74F583E0051B2D040795B415830841AB27B3C5D1A358E0F002718D181F90EB4831A9FC004AC99ADCEF51FC0ECBCD28EBDDEC2100D89DD9510AD71C22F27',1879000.00,'VND','pending',NULL,NULL,NULL,'2026-10-10 18:50:02','2026-10-10 18:50:02'),(2,11,'vnpay','ORD11f053b46ea42b248e5c8b772f12c49427','0','ORD11f053b46ea42b248e5c8b772f12c49427','a28c4f6bc8a280bbd1572f8793b7b56f97e82bf59157b870c64f11529ce482fa7e1ffe30e089abc482456ea447b00e524a0cda5bdf61f7087f7eb07b4af0d80e',1500000.00,'VND','failed','{\"vnp_Amount\": \"150000000\", \"vnp_TxnRef\": \"ORD11f053b46ea42b248e5c8b772f12c49427\", \"vnp_PayDate\": \"20261011020724\", \"vnp_TmnCode\": \"DC6089NP\", \"vnp_BankCode\": \"VNPAY\", \"vnp_CardType\": \"QRCODE\", \"vnp_OrderInfo\": \"Thanh toan don hang 11\", \"vnp_ResponseCode\": \"24\", \"vnp_TransactionNo\": \"0\", \"vnp_TransactionStatus\": \"02\"}',NULL,NULL,'2026-10-10 19:07:24','2026-10-10 19:10:31');
/*!40000 ALTER TABLE `payment_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `product_images`
--

DROP TABLE IF EXISTS `product_images`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `product_images` (
  `image_id` int unsigned NOT NULL AUTO_INCREMENT,
  `product_id` int unsigned NOT NULL,
  `image_url` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
  `alt_text` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sort_order` int NOT NULL DEFAULT '0',
  `is_primary` tinyint(1) NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`image_id`),
  KEY `idx_image_product` (`product_id`),
  KEY `idx_image_primary` (`product_id`,`is_primary`),
  CONSTRAINT `fk_product_image_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`product_id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=1426 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `product_images`
--

LOCK TABLES `product_images` WRITE;
/*!40000 ALTER TABLE `product_images` DISABLE KEYS */;
INSERT INTO `product_images` VALUES (2,1,'/uploads/products/adidas-adizero-adios-pro-4/2.png','Adidas Adizero Adios Pro 4 - góc bên',1,1,'2026-09-03 05:22:58'),(3,1,'/uploads/products/adidas-adizero-adios-pro-4/3.png','Adidas Adizero Adios Pro 4 - mặt đế',2,0,'2026-09-03 05:22:58'),(5,2,'/uploads/products/adidas-ultraboost-5/2.png','Adidas Ultraboost 5 - góc bên',1,1,'2026-09-03 05:22:58'),(6,2,'/uploads/products/adidas-ultraboost-5/3.png','Adidas Ultraboost 5 - mặt đế',2,0,'2026-09-03 05:22:58'),(11,4,'/uploads/products/yonex-astrox-100-zz/2.png','Yonex Astrox 100 ZZ - góc khác',1,1,'2026-09-03 05:22:58'),(12,4,'/uploads/products/yonex-astrox-100-zz/3.png','Yonex Astrox 100 ZZ - chi tiết',2,0,'2026-09-03 05:22:58'),(14,5,'/uploads/products/yonex-nanoflare-1000-z/2.png','Yonex Nanoflare 1000 Z - góc khác',1,1,'2026-09-03 05:22:58'),(15,5,'/uploads/products/yonex-nanoflare-1000-z/3.png','Yonex Nanoflare 1000 Z - chi tiết',2,0,'2026-09-03 05:22:58'),(17,6,'/uploads/products/victor-thruster-ryuga-ii-pro/2.png','Victor Thruster Ryuga II Pro - góc khác',1,1,'2026-09-03 05:22:58'),(18,6,'/uploads/products/victor-thruster-ryuga-ii-pro/3.png','Victor Thruster Ryuga II Pro - chi tiết',2,0,'2026-09-03 05:22:58'),(1214,150,'/uploads/products/vot-cau-long-vnb-v88-xanh-chinh-hang/2.png','Vợt cầu lông VNB V88 xanh chính hãng',1,1,'2026-09-24 08:37:55'),(1216,151,'/uploads/products/vot-cau-long-vnb-v88-cam-chinh-hang/2.png','Vợt cầu lông VNB V88 cam chính hãng',1,1,'2026-09-24 08:37:55'),(1217,151,'/uploads/products/vot-cau-long-vnb-v88-cam-chinh-hang/3.png','Vợt cầu lông VNB V88 cam chính hãng',2,0,'2026-09-24 08:37:55'),(1218,151,'/uploads/products/vot-cau-long-vnb-v88-cam-chinh-hang/4.png','Vợt cầu lông VNB V88 cam chính hãng',3,0,'2026-09-24 08:37:55'),(1220,152,'/uploads/products/vot-cau-long-vnb-carbon-training-150g-chinh-hang/2.png','Vợt cầu lông VNB Carbon Training 150g chính hãng',1,1,'2026-09-24 08:37:55'),(1221,152,'/uploads/products/vot-cau-long-vnb-carbon-training-150g-chinh-hang/3.png','Vợt cầu lông VNB Carbon Training 150g chính hãng',2,0,'2026-09-24 08:37:55'),(1222,152,'/uploads/products/vot-cau-long-vnb-carbon-training-150g-chinh-hang/4.png','Vợt cầu lông VNB Carbon Training 150g chính hãng',3,0,'2026-09-24 08:37:55'),(1223,152,'/uploads/products/vot-cau-long-vnb-carbon-training-150g-chinh-hang/5.png','Vợt cầu lông VNB Carbon Training 150g chính hãng',4,0,'2026-09-24 08:37:55'),(1225,153,'/uploads/products/vot-cau-long-victor-drivex-12-o-zheng-siwei/2.png','Vợt Cầu Lông Victor DriveX 12 O Zheng Siwei',1,1,'2026-09-24 08:37:55'),(1226,153,'/uploads/products/vot-cau-long-victor-drivex-12-o-zheng-siwei/3.png','Vợt Cầu Lông Victor DriveX 12 O Zheng Siwei',2,0,'2026-09-24 08:37:55'),(1227,153,'/uploads/products/vot-cau-long-victor-drivex-12-o-zheng-siwei/4.png','Vợt Cầu Lông Victor DriveX 12 O Zheng Siwei',3,0,'2026-09-24 08:37:55'),(1228,153,'/uploads/products/vot-cau-long-victor-drivex-12-o-zheng-siwei/5.png','Vợt Cầu Lông Victor DriveX 12 O Zheng Siwei',4,0,'2026-09-24 08:37:55'),(1230,154,'/uploads/products/vot-cau-long-vnb-tc88b-chinh-hang/2.png','Vợt cầu lông VNB TC88B chính hãng',1,1,'2026-09-24 08:37:55'),(1232,155,'/uploads/products/vot-cau-long-vnb-tc88c-chinh-hang/2.png','Vợt cầu lông VNB TC88C chính hãng',1,1,'2026-09-24 08:37:55'),(1234,156,'/uploads/products/vot-cau-long-vnb-v200i-hong-chinh-hang/2.png','Vợt cầu lông VNB V200i Hồng chính hãng',1,1,'2026-09-24 08:37:55'),(1235,156,'/uploads/products/vot-cau-long-vnb-v200i-hong-chinh-hang/3.png','Vợt cầu lông VNB V200i Hồng chính hãng',2,0,'2026-09-24 08:37:55'),(1236,156,'/uploads/products/vot-cau-long-vnb-v200i-hong-chinh-hang/4.png','Vợt cầu lông VNB V200i Hồng chính hãng',3,0,'2026-09-24 08:37:55'),(1238,157,'/uploads/products/vot-cau-long-vnb-v200-do-chinh-hang/2.png','Vợt cầu lông VNB V200 Đỏ chính hãng',1,1,'2026-09-24 08:37:55'),(1239,157,'/uploads/products/vot-cau-long-vnb-v200-do-chinh-hang/3.png','Vợt cầu lông VNB V200 Đỏ chính hãng',2,0,'2026-09-24 08:37:55'),(1241,158,'/uploads/products/vot-cau-long-vnb-v200-xanh-chinh-hang/2.png','Vợt cầu lông VNB V200 Xanh chính hãng',1,1,'2026-09-24 08:37:55'),(1242,158,'/uploads/products/vot-cau-long-vnb-v200-xanh-chinh-hang/3.png','Vợt cầu lông VNB V200 Xanh chính hãng',2,0,'2026-09-24 08:37:55'),(1244,159,'/uploads/products/cap-vot-cau-long-kumpoo-tre-em-poping-candy-chinh-hang/2.png','Cặp vợt cầu lông Kumpoo trẻ em Poping Candy chính hãng',1,1,'2026-09-24 08:37:55'),(1246,160,'/uploads/products/vot-cau-long-felet-arcana/2.png','Vợt cầu lông Felet Arcana',1,1,'2026-09-24 08:37:55'),(1247,160,'/uploads/products/vot-cau-long-felet-arcana/3.png','Vợt cầu lông Felet Arcana',2,0,'2026-09-24 08:37:55'),(1248,160,'/uploads/products/vot-cau-long-felet-arcana/4.png','Vợt cầu lông Felet Arcana',3,0,'2026-09-24 08:37:55'),(1249,160,'/uploads/products/vot-cau-long-felet-arcana/5.png','Vợt cầu lông Felet Arcana',4,0,'2026-09-24 08:37:55'),(1251,161,'/uploads/products/vot-cau-long-victor-auraspeed-3200/2.png','Vợt cầu lông Victor Auraspeed 3200',1,1,'2026-09-24 08:37:55'),(1252,161,'/uploads/products/vot-cau-long-victor-auraspeed-3200/3.png','Vợt cầu lông Victor Auraspeed 3200',2,0,'2026-09-24 08:37:55'),(1253,161,'/uploads/products/vot-cau-long-victor-auraspeed-3200/4.png','Vợt cầu lông Victor Auraspeed 3200',3,0,'2026-09-24 08:37:55'),(1254,161,'/uploads/products/vot-cau-long-victor-auraspeed-3200/5.png','Vợt cầu lông Victor Auraspeed 3200',4,0,'2026-09-24 08:37:55'),(1256,162,'/uploads/products/vot-cau-long-taro-warrior-s-force-vtr01-2601-chinh-hang/2.png','Vợt cầu lông Taro Warrior\'s Force VTR01-2601 chính hãng',1,1,'2026-09-24 08:37:55'),(1258,163,'/uploads/products/vot-cau-long-taro-blaze-hunter-vtr01-2602-chinh-hang/2.png','Vợt cầu lông Taro Blaze Hunter VTR01-2602 chính hãng',1,1,'2026-09-24 08:37:55'),(1260,164,'/uploads/products/vot-cau-long-taro-aura-zenith-vtr01-2608-chinh-hang/2.png','Vợt cầu lông Taro Aura Zenith VTR01-2608 chính hãng',1,1,'2026-09-24 08:37:55'),(1262,165,'/uploads/products/vot-cau-long-victor-auraspeed-100x-td/2.png','Vợt cầu lông Victor Auraspeed 100X TD',1,1,'2026-09-24 08:37:55'),(1263,165,'/uploads/products/vot-cau-long-victor-auraspeed-100x-td/3.png','Vợt cầu lông Victor Auraspeed 100X TD',2,0,'2026-09-24 08:37:55'),(1264,165,'/uploads/products/vot-cau-long-victor-auraspeed-100x-td/4.png','Vợt cầu lông Victor Auraspeed 100X TD',3,0,'2026-09-24 08:37:55'),(1265,165,'/uploads/products/vot-cau-long-victor-auraspeed-100x-td/5.png','Vợt cầu lông Victor Auraspeed 100X TD',4,0,'2026-09-24 08:37:55'),(1267,166,'/uploads/products/vot-cau-long-felet-tai-g-comfort-chinh-hang/2.png','Vợt cầu lông Felet Tai-G Comfort chính hãng',1,1,'2026-09-24 08:37:55'),(1268,166,'/uploads/products/vot-cau-long-felet-tai-g-comfort-chinh-hang/3.png','Vợt cầu lông Felet Tai-G Comfort chính hãng',2,0,'2026-09-24 08:37:55'),(1269,166,'/uploads/products/vot-cau-long-felet-tai-g-comfort-chinh-hang/4.png','Vợt cầu lông Felet Tai-G Comfort chính hãng',3,0,'2026-09-24 08:37:55'),(1271,167,'/uploads/products/vot-cau-long-felet-neo-722/2.png','Vợt cầu lông Felet Neo 722',1,1,'2026-09-24 08:37:55'),(1272,167,'/uploads/products/vot-cau-long-felet-neo-722/3.png','Vợt cầu lông Felet Neo 722',2,0,'2026-09-24 08:37:55'),(1273,167,'/uploads/products/vot-cau-long-felet-neo-722/4.png','Vợt cầu lông Felet Neo 722',3,0,'2026-09-24 08:37:55'),(1274,167,'/uploads/products/vot-cau-long-felet-neo-722/5.png','Vợt cầu lông Felet Neo 722',4,0,'2026-09-24 08:37:55'),(1276,168,'/uploads/products/vot-cau-long-felet-lavender-bloom-chinh-hang/2.png','Vợt cầu lông Felet Lavender Bloom chính hãng',1,1,'2026-09-24 08:37:55'),(1277,168,'/uploads/products/vot-cau-long-felet-lavender-bloom-chinh-hang/3.png','Vợt cầu lông Felet Lavender Bloom chính hãng',2,0,'2026-09-24 08:37:55'),(1278,168,'/uploads/products/vot-cau-long-felet-lavender-bloom-chinh-hang/4.png','Vợt cầu lông Felet Lavender Bloom chính hãng',3,0,'2026-09-24 08:37:55'),(1280,169,'/uploads/products/vot-cau-long-felet-jade-bloom-chinh-hang/2.png','Vợt cầu lông Felet Jade Bloom chính hãng',1,1,'2026-09-24 08:37:55'),(1281,169,'/uploads/products/vot-cau-long-felet-jade-bloom-chinh-hang/3.png','Vợt cầu lông Felet Jade Bloom chính hãng',2,0,'2026-09-24 08:37:55'),(1282,169,'/uploads/products/vot-cau-long-felet-jade-bloom-chinh-hang/4.png','Vợt cầu lông Felet Jade Bloom chính hãng',3,0,'2026-09-24 08:37:55'),(1284,170,'/uploads/products/vot-cau-long-felet-crystal-bloom-chinh-hang/2.png','Vợt cầu lông Felet Crystal Bloom chính hãng',1,1,'2026-09-24 08:37:55'),(1285,170,'/uploads/products/vot-cau-long-felet-crystal-bloom-chinh-hang/3.png','Vợt cầu lông Felet Crystal Bloom chính hãng',2,0,'2026-09-24 08:37:55'),(1286,170,'/uploads/products/vot-cau-long-felet-crystal-bloom-chinh-hang/4.png','Vợt cầu lông Felet Crystal Bloom chính hãng',3,0,'2026-09-24 08:37:55'),(1288,171,'/uploads/products/vot-cau-long-felet-cherry-bloom-chinh-hang/2.png','Vợt cầu lông Felet Cherry Bloom chính hãng',1,1,'2026-09-24 08:37:55'),(1289,171,'/uploads/products/vot-cau-long-felet-cherry-bloom-chinh-hang/3.png','Vợt cầu lông Felet Cherry Bloom chính hãng',2,0,'2026-09-24 08:37:55'),(1290,171,'/uploads/products/vot-cau-long-felet-cherry-bloom-chinh-hang/4.png','Vợt cầu lông Felet Cherry Bloom chính hãng',3,0,'2026-09-24 08:37:55'),(1292,172,'/uploads/products/vot-cau-long-hundred-nitrix-80-bullet-chinh-hang/2.png','Vợt cầu lông Hundred Nitrix 80 Bullet chính hãng',1,1,'2026-09-24 08:37:55'),(1293,172,'/uploads/products/vot-cau-long-hundred-nitrix-80-bullet-chinh-hang/3.png','Vợt cầu lông Hundred Nitrix 80 Bullet chính hãng',2,0,'2026-09-24 08:37:55'),(1295,173,'/uploads/products/vot-cau-long-kumpoo-qf-13/2.png','Vợt cầu lông Kumpoo QF-13',1,1,'2026-09-24 08:37:55'),(1296,173,'/uploads/products/vot-cau-long-kumpoo-qf-13/3.png','Vợt cầu lông Kumpoo QF-13',2,0,'2026-09-24 08:37:55'),(1297,173,'/uploads/products/vot-cau-long-kumpoo-qf-13/4.png','Vợt cầu lông Kumpoo QF-13',3,0,'2026-09-24 08:37:55'),(1298,173,'/uploads/products/vot-cau-long-kumpoo-qf-13/5.png','Vợt cầu lông Kumpoo QF-13',4,0,'2026-09-24 08:37:55'),(1300,174,'/uploads/products/vot-cau-long-kumpoo-qf-12/2.png','Vợt cầu lông Kumpoo QF-12',1,1,'2026-09-24 08:37:55'),(1301,174,'/uploads/products/vot-cau-long-kumpoo-qf-12/3.png','Vợt cầu lông Kumpoo QF-12',2,0,'2026-09-24 08:37:55'),(1302,174,'/uploads/products/vot-cau-long-kumpoo-qf-12/4.png','Vợt cầu lông Kumpoo QF-12',3,0,'2026-09-24 08:37:55'),(1303,174,'/uploads/products/vot-cau-long-kumpoo-qf-12/5.png','Vợt cầu lông Kumpoo QF-12',4,0,'2026-09-24 08:37:55'),(1305,175,'/uploads/products/vot-cau-long-kumpoo-ride-the-wind-s-xam-chinh-hang/2.png','Vợt cầu lông Kumpoo Ride The Wind S - Xám chính hãng',1,1,'2026-09-24 08:37:55'),(1306,175,'/uploads/products/vot-cau-long-kumpoo-ride-the-wind-s-xam-chinh-hang/3.png','Vợt cầu lông Kumpoo Ride The Wind S - Xám chính hãng',2,0,'2026-09-24 08:37:55'),(1307,175,'/uploads/products/vot-cau-long-kumpoo-ride-the-wind-s-xam-chinh-hang/4.png','Vợt cầu lông Kumpoo Ride The Wind S - Xám chính hãng',3,0,'2026-09-24 08:37:55'),(1308,175,'/uploads/products/vot-cau-long-kumpoo-ride-the-wind-s-xam-chinh-hang/5.png','Vợt cầu lông Kumpoo Ride The Wind S - Xám chính hãng',4,0,'2026-09-24 08:37:55'),(1310,176,'/uploads/products/vot-cau-long-kumpoo-ak7-ii-chinh-hang/2.png','Vợt cầu lông Kumpoo AK7 II chính hãng',1,1,'2026-09-24 08:37:55'),(1311,176,'/uploads/products/vot-cau-long-kumpoo-ak7-ii-chinh-hang/3.png','Vợt cầu lông Kumpoo AK7 II chính hãng',2,0,'2026-09-24 08:37:55'),(1312,176,'/uploads/products/vot-cau-long-kumpoo-ak7-ii-chinh-hang/4.png','Vợt cầu lông Kumpoo AK7 II chính hãng',3,0,'2026-09-24 08:37:55'),(1313,176,'/uploads/products/vot-cau-long-kumpoo-ak7-ii-chinh-hang/5.png','Vợt cầu lông Kumpoo AK7 II chính hãng',4,0,'2026-09-24 08:37:55'),(1315,177,'/uploads/products/vot-cau-long-kumpoo-pines-ii/2.png','Vợt cầu lông Kumpoo Pines II',1,1,'2026-09-24 08:37:55'),(1316,177,'/uploads/products/vot-cau-long-kumpoo-pines-ii/3.png','Vợt cầu lông Kumpoo Pines II',2,0,'2026-09-24 08:37:55'),(1317,177,'/uploads/products/vot-cau-long-kumpoo-pines-ii/4.png','Vợt cầu lông Kumpoo Pines II',3,0,'2026-09-24 08:37:55'),(1318,177,'/uploads/products/vot-cau-long-kumpoo-pines-ii/5.png','Vợt cầu lông Kumpoo Pines II',4,0,'2026-09-24 08:37:55'),(1320,178,'/uploads/products/vot-cau-long-kumpoo-dream/2.png','Vợt cầu lông Kumpoo Dream',1,1,'2026-09-24 08:37:55'),(1321,178,'/uploads/products/vot-cau-long-kumpoo-dream/3.png','Vợt cầu lông Kumpoo Dream',2,0,'2026-09-24 08:37:55'),(1322,178,'/uploads/products/vot-cau-long-kumpoo-dream/4.png','Vợt cầu lông Kumpoo Dream',3,0,'2026-09-24 08:37:55'),(1323,178,'/uploads/products/vot-cau-long-kumpoo-dream/5.png','Vợt cầu lông Kumpoo Dream',4,0,'2026-09-24 08:37:55'),(1325,179,'/uploads/products/vot-cau-long-kumpoo-qf-10/2.png','Vợt cầu lông Kumpoo QF-10',1,1,'2026-09-24 08:37:55'),(1326,179,'/uploads/products/vot-cau-long-kumpoo-qf-10/3.png','Vợt cầu lông Kumpoo QF-10',2,0,'2026-09-24 08:37:55'),(1327,179,'/uploads/products/vot-cau-long-kumpoo-qf-10/4.png','Vợt cầu lông Kumpoo QF-10',3,0,'2026-09-24 08:37:55'),(1328,179,'/uploads/products/vot-cau-long-kumpoo-qf-10/5.png','Vợt cầu lông Kumpoo QF-10',4,0,'2026-09-24 08:37:55'),(1330,180,'/uploads/products/vot-cau-long-kumpoo-lorie-10/2.png','Vợt cầu lông Kumpoo Lorie 10',1,1,'2026-09-24 08:37:55'),(1331,180,'/uploads/products/vot-cau-long-kumpoo-lorie-10/3.png','Vợt cầu lông Kumpoo Lorie 10',2,0,'2026-09-24 08:37:55'),(1332,180,'/uploads/products/vot-cau-long-kumpoo-lorie-10/4.png','Vợt cầu lông Kumpoo Lorie 10',3,0,'2026-09-24 08:37:55'),(1333,180,'/uploads/products/vot-cau-long-kumpoo-lorie-10/5.png','Vợt cầu lông Kumpoo Lorie 10',4,0,'2026-09-24 08:37:55'),(1335,181,'/uploads/products/vot-cau-long-kumpoo-shuriken-pro/2.png','Vợt cầu lông Kumpoo Shuriken Pro',1,1,'2026-09-24 08:37:55'),(1336,181,'/uploads/products/vot-cau-long-kumpoo-shuriken-pro/3.png','Vợt cầu lông Kumpoo Shuriken Pro',2,0,'2026-09-24 08:37:55'),(1337,181,'/uploads/products/vot-cau-long-kumpoo-shuriken-pro/4.png','Vợt cầu lông Kumpoo Shuriken Pro',3,0,'2026-09-24 08:37:55'),(1338,181,'/uploads/products/vot-cau-long-kumpoo-shuriken-pro/5.png','Vợt cầu lông Kumpoo Shuriken Pro',4,0,'2026-09-24 08:37:55'),(1340,182,'/uploads/products/vot-cau-long-kumpoo-kunai-pro-chinh-hang/2.png','Vợt cầu lông Kumpoo Kunai Pro chính hãng',1,1,'2026-09-24 08:37:55'),(1341,182,'/uploads/products/vot-cau-long-kumpoo-kunai-pro-chinh-hang/3.png','Vợt cầu lông Kumpoo Kunai Pro chính hãng',2,0,'2026-09-24 08:37:55'),(1342,182,'/uploads/products/vot-cau-long-kumpoo-kunai-pro-chinh-hang/4.png','Vợt cầu lông Kumpoo Kunai Pro chính hãng',3,0,'2026-09-24 08:37:55'),(1343,182,'/uploads/products/vot-cau-long-kumpoo-kunai-pro-chinh-hang/5.png','Vợt cầu lông Kumpoo Kunai Pro chính hãng',4,0,'2026-09-24 08:37:55'),(1345,183,'/uploads/products/vot-cau-long-kumpoo-blue-dome-chinh-hang/2.png','Vợt cầu lông Kumpoo Blue Dome chính hãng',1,1,'2026-09-24 08:37:55'),(1346,183,'/uploads/products/vot-cau-long-kumpoo-blue-dome-chinh-hang/3.png','Vợt cầu lông Kumpoo Blue Dome chính hãng',2,0,'2026-09-24 08:37:55'),(1347,183,'/uploads/products/vot-cau-long-kumpoo-blue-dome-chinh-hang/4.png','Vợt cầu lông Kumpoo Blue Dome chính hãng',3,0,'2026-09-24 08:37:55'),(1348,183,'/uploads/products/vot-cau-long-kumpoo-blue-dome-chinh-hang/5.png','Vợt cầu lông Kumpoo Blue Dome chính hãng',4,0,'2026-09-24 08:37:55'),(1350,184,'/uploads/products/vot-cau-long-kumpoo-white-dew-chinh-hang/2.png','Vợt cầu lông Kumpoo White Dew chính hãng',1,1,'2026-09-24 08:37:55'),(1351,184,'/uploads/products/vot-cau-long-kumpoo-white-dew-chinh-hang/3.png','Vợt cầu lông Kumpoo White Dew chính hãng',2,0,'2026-09-24 08:37:55'),(1352,184,'/uploads/products/vot-cau-long-kumpoo-white-dew-chinh-hang/4.png','Vợt cầu lông Kumpoo White Dew chính hãng',3,0,'2026-09-24 08:37:55'),(1353,184,'/uploads/products/vot-cau-long-kumpoo-white-dew-chinh-hang/5.png','Vợt cầu lông Kumpoo White Dew chính hãng',4,0,'2026-09-24 08:37:55'),(1355,185,'/uploads/products/vot-cau-long-kumpoo-peach-blossom-chinh-hang/2.png','Vợt cầu lông Kumpoo Peach Blossom chính hãng',1,1,'2026-09-24 08:37:55'),(1356,185,'/uploads/products/vot-cau-long-kumpoo-peach-blossom-chinh-hang/3.png','Vợt cầu lông Kumpoo Peach Blossom chính hãng',2,0,'2026-09-24 08:37:55'),(1357,185,'/uploads/products/vot-cau-long-kumpoo-peach-blossom-chinh-hang/4.png','Vợt cầu lông Kumpoo Peach Blossom chính hãng',3,0,'2026-09-24 08:37:55'),(1358,185,'/uploads/products/vot-cau-long-kumpoo-peach-blossom-chinh-hang/5.png','Vợt cầu lông Kumpoo Peach Blossom chính hãng',4,0,'2026-09-24 08:37:55'),(1360,186,'/uploads/products/vot-cau-long-kumpoo-wintersweet-chinh-hang/2.png','Vợt cầu lông Kumpoo Wintersweet chính hãng',1,1,'2026-09-24 08:37:55'),(1361,186,'/uploads/products/vot-cau-long-kumpoo-wintersweet-chinh-hang/3.png','Vợt cầu lông Kumpoo Wintersweet chính hãng',2,0,'2026-09-24 08:37:55'),(1362,186,'/uploads/products/vot-cau-long-kumpoo-wintersweet-chinh-hang/4.png','Vợt cầu lông Kumpoo Wintersweet chính hãng',3,0,'2026-09-24 08:37:55'),(1363,186,'/uploads/products/vot-cau-long-kumpoo-wintersweet-chinh-hang/5.png','Vợt cầu lông Kumpoo Wintersweet chính hãng',4,0,'2026-09-24 08:37:55'),(1365,187,'/uploads/products/vot-cau-long-kumpoo-b-duck-cute/2.png','Vợt cầu lông Kumpoo B.DUCK Cute',1,1,'2026-09-24 08:37:55'),(1366,187,'/uploads/products/vot-cau-long-kumpoo-b-duck-cute/3.png','Vợt cầu lông Kumpoo B.DUCK Cute',2,0,'2026-09-24 08:37:55'),(1367,187,'/uploads/products/vot-cau-long-kumpoo-b-duck-cute/4.png','Vợt cầu lông Kumpoo B.DUCK Cute',3,0,'2026-09-24 08:37:55'),(1368,187,'/uploads/products/vot-cau-long-kumpoo-b-duck-cute/5.png','Vợt cầu lông Kumpoo B.DUCK Cute',4,0,'2026-09-24 08:37:55'),(1370,188,'/uploads/products/vot-cau-long-kumpoo-mc77-xanh-la-chinh-hang/2.png','Vợt cầu lông Kumpoo MC77 - Xanh lá chính hãng',1,1,'2026-09-24 08:37:55'),(1371,188,'/uploads/products/vot-cau-long-kumpoo-mc77-xanh-la-chinh-hang/3.png','Vợt cầu lông Kumpoo MC77 - Xanh lá chính hãng',2,0,'2026-09-24 08:37:55'),(1372,188,'/uploads/products/vot-cau-long-kumpoo-mc77-xanh-la-chinh-hang/4.png','Vợt cầu lông Kumpoo MC77 - Xanh lá chính hãng',3,0,'2026-09-24 08:37:55'),(1373,188,'/uploads/products/vot-cau-long-kumpoo-mc77-xanh-la-chinh-hang/5.png','Vợt cầu lông Kumpoo MC77 - Xanh lá chính hãng',4,0,'2026-09-24 08:37:55'),(1375,189,'/uploads/products/vot-cau-long-kumpoo-kz-10/2.png','Vợt cầu lông Kumpoo KZ-10',1,1,'2026-09-24 08:37:55'),(1376,189,'/uploads/products/vot-cau-long-kumpoo-kz-10/3.png','Vợt cầu lông Kumpoo KZ-10',2,0,'2026-09-24 08:37:55'),(1377,189,'/uploads/products/vot-cau-long-kumpoo-kz-10/4.png','Vợt cầu lông Kumpoo KZ-10',3,0,'2026-09-24 08:37:55'),(1378,189,'/uploads/products/vot-cau-long-kumpoo-kz-10/5.png','Vợt cầu lông Kumpoo KZ-10',4,0,'2026-09-24 08:37:55'),(1380,190,'/uploads/products/vot-cau-long-kumpoo-flower-dance-pro-chinh-hang/2.png','Vợt cầu lông Kumpoo Flower Dance Pro chính hãng',1,1,'2026-09-24 08:37:55'),(1381,190,'/uploads/products/vot-cau-long-kumpoo-flower-dance-pro-chinh-hang/3.png','Vợt cầu lông Kumpoo Flower Dance Pro chính hãng',2,0,'2026-09-24 08:37:55'),(1382,190,'/uploads/products/vot-cau-long-kumpoo-flower-dance-pro-chinh-hang/4.png','Vợt cầu lông Kumpoo Flower Dance Pro chính hãng',3,0,'2026-09-24 08:37:55'),(1383,190,'/uploads/products/vot-cau-long-kumpoo-flower-dance-pro-chinh-hang/5.png','Vợt cầu lông Kumpoo Flower Dance Pro chính hãng',4,0,'2026-09-24 08:37:55'),(1385,191,'/uploads/products/vot-cau-long-victor-thruster-ryuga-ii-pro-co26-victor-china-open-2026/2.png','Vợt Cầu Lông Victor Thruster Ryuga II Pro CO26 | Victor China Open 2026',1,1,'2026-09-24 08:37:55'),(1386,191,'/uploads/products/vot-cau-long-victor-thruster-ryuga-ii-pro-co26-victor-china-open-2026/3.png','Vợt Cầu Lông Victor Thruster Ryuga II Pro CO26 | Victor China Open 2026',2,0,'2026-09-24 08:37:55'),(1387,191,'/uploads/products/vot-cau-long-victor-thruster-ryuga-ii-pro-co26-victor-china-open-2026/4.png','Vợt Cầu Lông Victor Thruster Ryuga II Pro CO26 | Victor China Open 2026',3,0,'2026-09-24 08:37:55'),(1388,191,'/uploads/products/vot-cau-long-victor-thruster-ryuga-ii-pro-co26-victor-china-open-2026/5.png','Vợt Cầu Lông Victor Thruster Ryuga II Pro CO26 | Victor China Open 2026',4,0,'2026-09-24 08:37:55'),(1390,192,'/uploads/products/vot-cau-long-hundred-nano-neo-7000/2.png','Vợt cầu lông Hundred Nano Neo 7000',1,1,'2026-09-24 08:37:55'),(1391,192,'/uploads/products/vot-cau-long-hundred-nano-neo-7000/3.png','Vợt cầu lông Hundred Nano Neo 7000',2,0,'2026-09-24 08:37:55'),(1392,192,'/uploads/products/vot-cau-long-hundred-nano-neo-7000/4.png','Vợt cầu lông Hundred Nano Neo 7000',3,0,'2026-09-24 08:37:55'),(1393,192,'/uploads/products/vot-cau-long-hundred-nano-neo-7000/5.png','Vợt cầu lông Hundred Nano Neo 7000',4,0,'2026-09-24 08:37:55'),(1395,193,'/uploads/products/vot-cau-long-hundred-predator-84-extreme-xanh-luc-xam-dam-chinh-hang/2.png','Vợt cầu lông Hundred Predator 84 Extreme - Xanh lục/xám đậm chính hãng',1,1,'2026-09-24 08:37:55'),(1396,193,'/uploads/products/vot-cau-long-hundred-predator-84-extreme-xanh-luc-xam-dam-chinh-hang/3.png','Vợt cầu lông Hundred Predator 84 Extreme - Xanh lục/xám đậm chính hãng',2,0,'2026-09-24 08:37:55'),(1397,193,'/uploads/products/vot-cau-long-hundred-predator-84-extreme-xanh-luc-xam-dam-chinh-hang/4.png','Vợt cầu lông Hundred Predator 84 Extreme - Xanh lục/xám đậm chính hãng',3,0,'2026-09-24 08:37:55'),(1398,193,'/uploads/products/vot-cau-long-hundred-predator-84-extreme-xanh-luc-xam-dam-chinh-hang/5.png','Vợt cầu lông Hundred Predator 84 Extreme - Xanh lục/xám đậm chính hãng',4,0,'2026-09-24 08:37:55'),(1400,194,'/uploads/products/vot-cau-long-hundred-nitrix-10/2.png','Vợt cầu lông Hundred Nitrix 10',1,1,'2026-09-24 08:37:55'),(1401,194,'/uploads/products/vot-cau-long-hundred-nitrix-10/3.png','Vợt cầu lông Hundred Nitrix 10',2,0,'2026-09-24 08:37:55'),(1402,194,'/uploads/products/vot-cau-long-hundred-nitrix-10/4.png','Vợt cầu lông Hundred Nitrix 10',3,0,'2026-09-24 08:37:55'),(1403,194,'/uploads/products/vot-cau-long-hundred-nitrix-10/5.png','Vợt cầu lông Hundred Nitrix 10',4,0,'2026-09-24 08:37:55'),(1405,195,'/uploads/products/vot-cau-long-apacs-pro-commander-6-4-new-chinh-hang/2.png','Vợt cầu lông Apacs Pro Commander 6.4 New chính hãng',1,1,'2026-09-24 08:37:55'),(1406,195,'/uploads/products/vot-cau-long-apacs-pro-commander-6-4-new-chinh-hang/3.png','Vợt cầu lông Apacs Pro Commander 6.4 New chính hãng',2,0,'2026-09-24 08:37:55'),(1407,195,'/uploads/products/vot-cau-long-apacs-pro-commander-6-4-new-chinh-hang/4.png','Vợt cầu lông Apacs Pro Commander 6.4 New chính hãng',3,0,'2026-09-24 08:37:55'),(1408,195,'/uploads/products/vot-cau-long-apacs-pro-commander-6-4-new-chinh-hang/5.png','Vợt cầu lông Apacs Pro Commander 6.4 New chính hãng',4,0,'2026-09-24 08:37:55'),(1410,196,'/uploads/products/vot-cau-long-forza-precision-ti-x1-chinh-hang/2.png','Vợt cầu lông Forza Precision TI-X1 chính hãng',1,1,'2026-09-24 08:37:55'),(1411,196,'/uploads/products/vot-cau-long-forza-precision-ti-x1-chinh-hang/3.png','Vợt cầu lông Forza Precision TI-X1 chính hãng',2,0,'2026-09-24 08:37:55'),(1412,196,'/uploads/products/vot-cau-long-forza-precision-ti-x1-chinh-hang/4.png','Vợt cầu lông Forza Precision TI-X1 chính hãng',3,0,'2026-09-24 08:37:55'),(1414,197,'/uploads/products/vot-cau-long-forza-precision-72f-chinh-hang/2.png','Vợt cầu lông Forza Precision 72F chính hãng',1,1,'2026-09-24 08:37:55'),(1415,197,'/uploads/products/vot-cau-long-forza-precision-72f-chinh-hang/3.png','Vợt cầu lông Forza Precision 72F chính hãng',2,0,'2026-09-24 08:37:55'),(1416,197,'/uploads/products/vot-cau-long-forza-precision-72f-chinh-hang/4.png','Vợt cầu lông Forza Precision 72F chính hãng',3,0,'2026-09-24 08:37:55'),(1417,197,'/uploads/products/vot-cau-long-forza-precision-72f-chinh-hang/5.png','Vợt cầu lông Forza Precision 72F chính hãng',4,0,'2026-09-24 08:37:55'),(1419,198,'/uploads/products/vot-cau-long-forza-ht-power-30-v2-chinh-hang/2.png','Vợt cầu lông Forza HT Power 30-V2 chính hãng',1,1,'2026-09-24 08:37:55'),(1420,198,'/uploads/products/vot-cau-long-forza-ht-power-30-v2-chinh-hang/3.png','Vợt cầu lông Forza HT Power 30-V2 chính hãng',2,0,'2026-09-24 08:37:55'),(1421,198,'/uploads/products/vot-cau-long-forza-ht-power-30-v2-chinh-hang/4.png','Vợt cầu lông Forza HT Power 30-V2 chính hãng',3,0,'2026-09-24 08:37:55'),(1423,199,'/uploads/products/vot-cau-long-forza-precision-ti-x5-chinh-hang/2.png','Vợt cầu lông Forza Precision TI-X5 chính hãng',1,1,'2026-09-24 08:37:55'),(1424,199,'/uploads/products/vot-cau-long-forza-precision-ti-x5-chinh-hang/3.png','Vợt cầu lông Forza Precision TI-X5 chính hãng',2,0,'2026-09-24 08:37:55'),(1425,199,'/uploads/products/vot-cau-long-forza-precision-ti-x5-chinh-hang/4.png','Vợt cầu lông Forza Precision TI-X5 chính hãng',3,0,'2026-09-24 08:37:55');
/*!40000 ALTER TABLE `product_images` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `product_option_values`
--

DROP TABLE IF EXISTS `product_option_values`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `product_option_values` (
  `option_value_id` int unsigned NOT NULL AUTO_INCREMENT,
  `option_id` int unsigned NOT NULL,
  `value_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `value_code` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `color_hex` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sort_order` int NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`option_value_id`),
  UNIQUE KEY `uq_option_value` (`option_id`,`value_name`),
  KEY `idx_option_value_option` (`option_id`),
  CONSTRAINT `fk_option_value_option` FOREIGN KEY (`option_id`) REFERENCES `product_options` (`option_id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=608 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `product_option_values`
--

LOCK TABLES `product_option_values` WRITE;
/*!40000 ALTER TABLE `product_option_values` DISABLE KEYS */;
INSERT INTO `product_option_values` VALUES (1,1,'White / Black','white-black','#F7F7F5',1,'2026-09-03 05:22:58'),(2,1,'White / Red','white-red','#F7F7F5',2,'2026-09-03 05:22:58'),(3,2,'40','40',NULL,1,'2026-09-03 05:22:58'),(4,2,'41','41',NULL,2,'2026-09-03 05:22:58'),(5,2,'42','42',NULL,3,'2026-09-03 05:22:58'),(6,2,'43','43',NULL,4,'2026-09-03 05:22:58'),(7,3,'White','white','#F5F5F5',1,'2026-09-03 05:22:58'),(8,3,'Black','black','#111111',2,'2026-09-03 05:22:58'),(9,4,'40','40',NULL,1,'2026-09-03 05:22:58'),(10,4,'41','41',NULL,2,'2026-09-03 05:22:58'),(11,4,'42','42',NULL,3,'2026-09-03 05:22:58'),(12,4,'43','43',NULL,4,'2026-09-03 05:22:58'),(13,5,'White / Black','white-black','#F7F7F7',1,'2026-09-03 05:22:58'),(14,5,'Black / White','black-white','#151515',2,'2026-09-03 05:22:58'),(15,6,'40','40',NULL,1,'2026-09-03 05:22:58'),(16,6,'41','41',NULL,2,'2026-09-03 05:22:58'),(17,6,'42','42',NULL,3,'2026-09-03 05:22:58'),(18,6,'43','43',NULL,4,'2026-09-03 05:22:58'),(19,7,'4U','4U',NULL,1,'2026-09-03 05:22:58'),(20,7,'3U','3U',NULL,2,'2026-09-03 05:22:58'),(21,8,'G5','G5',NULL,1,'2026-09-03 05:22:58'),(22,8,'G4','G4',NULL,2,'2026-09-03 05:22:58'),(23,9,'4U','4U',NULL,1,'2026-09-03 05:22:58'),(24,9,'5U','5U',NULL,2,'2026-09-03 05:22:58'),(25,10,'G5','G5',NULL,1,'2026-09-03 05:22:58'),(26,10,'G4','G4',NULL,2,'2026-09-03 05:22:58'),(27,11,'4U','4U',NULL,1,'2026-09-03 05:22:58'),(28,11,'3U','3U',NULL,2,'2026-09-03 05:22:58'),(29,12,'G5','G5',NULL,1,'2026-09-03 05:22:58'),(30,12,'G4','G4',NULL,2,'2026-09-03 05:22:58'),(31,13,'White / Red','white-red','#F4F2ED',1,'2026-09-03 05:22:58'),(32,13,'White / Navy','white-navy','#F4F2ED',2,'2026-09-03 05:22:58'),(33,14,'39','39',NULL,1,'2026-09-03 05:22:58'),(34,14,'40','40',NULL,2,'2026-09-03 05:22:58'),(35,14,'41','41',NULL,3,'2026-09-03 05:22:58'),(36,14,'42','42',NULL,4,'2026-09-03 05:22:58'),(37,14,'43','43',NULL,5,'2026-09-03 05:22:58'),(38,15,'White / Black','white-black','#F5F5F5',1,'2026-09-03 05:22:58'),(39,15,'Black / Red','black-red','#111111',2,'2026-09-03 05:22:58'),(40,16,'39','39',NULL,1,'2026-09-03 05:22:58'),(41,16,'40','40',NULL,2,'2026-09-03 05:22:58'),(42,16,'41','41',NULL,3,'2026-09-03 05:22:58'),(43,16,'42','42',NULL,4,'2026-09-03 05:22:58'),(44,17,'White','white','#F5F5F5',1,'2026-09-03 05:22:58'),(45,17,'Black','black','#111111',2,'2026-09-03 05:22:58'),(46,18,'M','M',NULL,1,'2026-09-03 05:22:58'),(47,18,'L','L',NULL,2,'2026-09-03 05:22:58'),(48,18,'XL','XL',NULL,3,'2026-09-03 05:22:58'),(49,19,'4U','4U',NULL,1,'2026-09-03 05:22:58'),(50,19,'3U','3U',NULL,2,'2026-09-03 05:22:58'),(51,20,'S1','S1',NULL,1,'2026-09-03 05:22:58'),(52,20,'S2','S2',NULL,2,'2026-09-03 05:22:58'),(554,121,'Có bảo hành',NULL,NULL,1,'2026-09-24 08:37:55'),(555,121,'Không bảo hành',NULL,NULL,2,'2026-09-24 08:37:55'),(556,122,'Xanh Navy',NULL,NULL,1,'2026-09-24 08:37:55'),(557,122,'Xám',NULL,NULL,2,'2026-09-24 08:37:55'),(558,122,'Đen',NULL,NULL,3,'2026-09-24 08:37:55'),(559,122,'Trắng',NULL,NULL,4,'2026-09-24 08:37:55'),(560,123,'4U',NULL,NULL,1,'2026-09-24 08:37:55'),(561,124,'A',NULL,NULL,1,'2026-09-24 08:37:55'),(562,124,'B',NULL,NULL,2,'2026-09-24 08:37:55'),(563,124,'C',NULL,NULL,3,'2026-09-24 08:37:55'),(564,124,'H',NULL,NULL,4,'2026-09-24 08:37:55'),(565,124,'I',NULL,NULL,5,'2026-09-24 08:37:55'),(566,124,'L',NULL,NULL,6,'2026-09-24 08:37:55'),(567,124,'R',NULL,NULL,7,'2026-09-24 08:37:55'),(568,124,'S',NULL,NULL,8,'2026-09-24 08:37:55'),(569,125,'3U5 4U5',NULL,NULL,1,'2026-09-24 08:37:55'),(570,126,'Không bảo hành',NULL,NULL,1,'2026-09-24 08:37:55'),(571,127,'Black Green',NULL,NULL,1,'2026-09-24 08:37:55'),(572,127,'Purple Rose Red',NULL,NULL,2,'2026-09-24 08:37:55'),(573,127,'White Blue',NULL,NULL,3,'2026-09-24 08:37:55'),(574,127,'White Yellow',NULL,NULL,4,'2026-09-24 08:37:55'),(575,128,'4U',NULL,NULL,1,'2026-09-24 08:37:55'),(576,129,'Hồng',NULL,NULL,1,'2026-09-24 08:37:55'),(577,129,'Xanh',NULL,NULL,2,'2026-09-24 08:37:55'),(578,130,'Hồng',NULL,NULL,1,'2026-09-24 08:37:55'),(579,130,'Xanh',NULL,NULL,2,'2026-09-24 08:37:55'),(580,131,'Hồng',NULL,NULL,1,'2026-09-24 08:37:55'),(581,131,'Xanh',NULL,NULL,2,'2026-09-24 08:37:55'),(582,132,'Hồng',NULL,NULL,1,'2026-09-24 08:37:55'),(583,132,'Trắng',NULL,NULL,2,'2026-09-24 08:37:55'),(584,133,'Tím',NULL,NULL,1,'2026-09-24 08:37:55'),(585,133,'Xanh',NULL,NULL,2,'2026-09-24 08:37:55'),(586,133,'Xanh lá',NULL,NULL,3,'2026-09-24 08:37:55'),(587,134,'Hồng',NULL,NULL,1,'2026-09-24 08:37:55'),(588,134,'Xanh',NULL,NULL,2,'2026-09-24 08:37:55'),(589,135,'Xanh lá',NULL,NULL,1,'2026-09-24 08:37:55'),(590,135,'Xanh',NULL,NULL,2,'2026-09-24 08:37:55'),(591,135,'Tím',NULL,NULL,3,'2026-09-24 08:37:55'),(592,136,'Trắng',NULL,NULL,1,'2026-09-24 08:37:55'),(593,136,'Vàng',NULL,NULL,2,'2026-09-24 08:37:55'),(594,137,'Trắng',NULL,NULL,1,'2026-09-24 08:37:55'),(595,137,'Xanh',NULL,NULL,2,'2026-09-24 08:37:55'),(596,138,'Than/đen',NULL,NULL,1,'2026-09-24 08:37:55'),(597,138,'Vàng/đen',NULL,NULL,2,'2026-09-24 08:37:55'),(598,138,'Đỏ đậm',NULL,NULL,3,'2026-09-24 08:37:55'),(599,138,'Đen',NULL,NULL,4,'2026-09-24 08:37:55'),(600,138,'Xanh đại dương/đen',NULL,NULL,5,'2026-09-24 08:37:55'),(601,138,'Xanh navy/đen',NULL,NULL,6,'2026-09-24 08:37:55'),(602,139,'4U',NULL,NULL,1,'2026-09-24 08:37:55'),(603,139,'5U',NULL,NULL,2,'2026-09-24 08:37:55'),(604,140,'Đen',NULL,NULL,1,'2026-09-24 08:37:55'),(605,140,'Trắng ngọc trai',NULL,NULL,2,'2026-09-24 08:37:55'),(606,141,'4U',NULL,NULL,1,'2026-09-24 08:37:55'),(607,141,'5U',NULL,NULL,2,'2026-09-24 08:37:55');
/*!40000 ALTER TABLE `product_option_values` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `product_options`
--

DROP TABLE IF EXISTS `product_options`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `product_options` (
  `option_id` int unsigned NOT NULL AUTO_INCREMENT,
  `product_id` int unsigned NOT NULL,
  `option_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `option_type` enum('text','color') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'text',
  `sort_order` int NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`option_id`),
  UNIQUE KEY `uq_product_option` (`product_id`,`option_name`),
  KEY `idx_option_product` (`product_id`),
  CONSTRAINT `fk_product_option_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`product_id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=142 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `product_options`
--

LOCK TABLES `product_options` WRITE;
/*!40000 ALTER TABLE `product_options` DISABLE KEYS */;
INSERT INTO `product_options` VALUES (1,1,'Màu sắc','color',1,'2026-09-03 05:22:58'),(2,1,'Kích thước','text',2,'2026-09-03 05:22:58'),(3,2,'Màu sắc','color',1,'2026-09-03 05:22:58'),(4,2,'Kích thước','text',2,'2026-09-03 05:22:58'),(5,3,'Màu sắc','color',1,'2026-09-03 05:22:58'),(6,3,'Kích thước','text',2,'2026-09-03 05:22:58'),(7,4,'Trọng lượng','text',1,'2026-09-03 05:22:58'),(8,4,'Cán vợt','text',2,'2026-09-03 05:22:58'),(9,5,'Trọng lượng','text',1,'2026-09-03 05:22:58'),(10,5,'Cán vợt','text',2,'2026-09-03 05:22:58'),(11,6,'Trọng lượng','text',1,'2026-09-03 05:22:58'),(12,6,'Cán vợt','text',2,'2026-09-03 05:22:58'),(13,7,'Màu sắc','color',1,'2026-09-03 05:22:58'),(14,7,'Kích thước','text',2,'2026-09-03 05:22:58'),(15,8,'Màu sắc','color',1,'2026-09-03 05:22:58'),(16,8,'Kích thước','text',2,'2026-09-03 05:22:58'),(17,9,'Màu sắc','color',1,'2026-09-03 05:22:58'),(18,9,'Kích thước','text',2,'2026-09-03 05:22:58'),(19,10,'Trọng lượng','text',1,'2026-09-03 05:22:58'),(20,10,'Cán vợt','text',2,'2026-09-03 05:22:58'),(121,153,'Phiên bản','text',1,'2026-09-24 08:37:55'),(122,160,'Màu sắc','text',1,'2026-09-24 08:37:55'),(123,160,'Size','text',2,'2026-09-24 08:37:55'),(124,161,'Màu sắc','text',1,'2026-09-24 08:37:55'),(125,161,'Size','text',2,'2026-09-24 08:37:55'),(126,165,'Phiên bản','text',1,'2026-09-24 08:37:55'),(127,167,'Màu sắc','text',1,'2026-09-24 08:37:55'),(128,167,'Size','text',2,'2026-09-24 08:37:55'),(129,173,'Màu sắc','text',1,'2026-09-24 08:37:55'),(130,174,'Màu sắc','text',1,'2026-09-24 08:37:55'),(131,177,'Màu sắc','text',1,'2026-09-24 08:37:55'),(132,178,'Màu sắc','text',1,'2026-09-24 08:37:55'),(133,179,'Màu sắc','text',1,'2026-09-24 08:37:55'),(134,180,'Màu sắc','text',1,'2026-09-24 08:37:55'),(135,181,'Màu sắc','text',1,'2026-09-24 08:37:55'),(136,187,'Màu sắc','text',1,'2026-09-24 08:37:55'),(137,189,'Màu sắc','text',1,'2026-09-24 08:37:55'),(138,192,'Màu sắc','text',1,'2026-09-24 08:37:55'),(139,192,'Size','text',2,'2026-09-24 08:37:55'),(140,194,'Màu sắc','text',1,'2026-09-24 08:37:55'),(141,194,'Size','text',2,'2026-09-24 08:37:55');
/*!40000 ALTER TABLE `product_options` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `product_reviews`
--

DROP TABLE IF EXISTS `product_reviews`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `product_reviews` (
  `review_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `product_id` int unsigned NOT NULL,
  `variant_id` int unsigned DEFAULT NULL,
  `user_id` int unsigned NOT NULL,
  `order_item_id` bigint unsigned DEFAULT NULL,
  `rating` tinyint NOT NULL,
  `review_title` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `review_content` text COLLATE utf8mb4_unicode_ci,
  `review_status` enum('pending','approved','rejected') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `is_verified_purchase` tinyint(1) NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`review_id`),
  UNIQUE KEY `uq_review_order_item` (`order_item_id`),
  KEY `idx_review_product` (`product_id`),
  KEY `idx_review_variant` (`variant_id`),
  KEY `idx_review_user` (`user_id`),
  KEY `idx_review_rating` (`rating`),
  KEY `idx_review_status` (`review_status`),
  CONSTRAINT `fk_review_order_item` FOREIGN KEY (`order_item_id`) REFERENCES `order_items` (`order_item_id`) ON DELETE SET NULL,
  CONSTRAINT `fk_review_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`product_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_review_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_review_variant` FOREIGN KEY (`variant_id`) REFERENCES `product_variants` (`variant_id`) ON DELETE SET NULL,
  CONSTRAINT `chk_review_rating` CHECK ((`rating` between 1 and 5))
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `product_reviews`
--

LOCK TABLES `product_reviews` WRITE;
/*!40000 ALTER TABLE `product_reviews` DISABLE KEYS */;
/*!40000 ALTER TABLE `product_reviews` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `product_translations`
--

DROP TABLE IF EXISTS `product_translations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `product_translations` (
  `translation_id` int unsigned NOT NULL AUTO_INCREMENT,
  `product_id` int unsigned NOT NULL,
  `language_code` enum('vi','en') COLLATE utf8mb4_unicode_ci NOT NULL,
  `product_name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `short_description` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `description` longtext COLLATE utf8mb4_unicode_ci,
  `seo_title` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `seo_description` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`translation_id`),
  UNIQUE KEY `uq_product_language` (`product_id`,`language_code`),
  KEY `idx_translation_product` (`product_id`),
  CONSTRAINT `fk_product_translation_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`product_id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=1100 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `product_translations`
--

LOCK TABLES `product_translations` WRITE;
/*!40000 ALTER TABLE `product_translations` DISABLE KEYS */;
INSERT INTO `product_translations` VALUES (1,1,'vi','Adidas Adizero Adios Pro 4','Giày chạy bộ hiệu năng cao dành cho các buổi chạy tốc độ và thi đấu.','Adidas Adizero Adios Pro 4 là mẫu giày chạy bộ hiệu năng cao dành cho người chạy nghiêm túc.','Adidas Adizero Adios Pro 4 | ZoSan','Giày chạy bộ Adidas Adizero Adios Pro 4 chính hãng.','2026-09-03 05:22:58','2026-09-03 05:22:58'),(2,1,'en','Adidas Adizero Adios Pro 4','High-performance running shoe for speed sessions and race day.','Adidas Adizero Adios Pro 4 is a high-performance road running shoe designed for speed and race day.','Adidas Adizero Adios Pro 4 | ZoSan','Official Adidas Adizero Adios Pro 4 running shoe.','2026-09-03 05:22:58','2026-09-03 05:22:58'),(3,2,'vi','Adidas Ultraboost 5','Giày chạy bộ hàng ngày với đệm êm và thiết kế hiện đại.','Mẫu giày chạy bộ hàng ngày ưu tiên sự thoải mái và độ êm.','Adidas Ultraboost 5 | ZoSan','Adidas Ultraboost 5 chính hãng.','2026-09-03 05:22:58','2026-09-03 05:22:58'),(4,2,'en','Adidas Ultraboost 5','Daily running shoe with responsive cushioning.','A comfortable daily running shoe designed for everyday training.','Adidas Ultraboost 5 | ZoSan','Official Adidas Ultraboost 5.','2026-09-03 05:22:58','2026-09-03 05:22:58'),(5,3,'vi','Nike Pegasus 41','Giày chạy bộ đa dụng cho luyện tập hàng ngày.','Giày chạy bộ linh hoạt cho luyện tập thường xuyên.','Nike Pegasus 41 | ZoSan','Nike Pegasus 41 chính hãng.','2026-09-03 05:22:58','2026-09-03 05:22:58'),(6,3,'en','Nike Pegasus 41','Versatile daily running shoe.','A versatile road running shoe for regular training.','Nike Pegasus 41 | ZoSan','Official Nike Pegasus 41.','2026-09-03 05:22:58','2026-09-03 05:22:58'),(7,4,'vi','Yonex Astrox 100 ZZ','Vợt cầu lông thiên công dành cho người chơi nâng cao.','Vợt cầu lông thiên công với khả năng xử lý nhanh và mạnh.','Yonex Astrox 100 ZZ | ZoSan','Yonex Astrox 100 ZZ chính hãng.','2026-09-03 05:22:58','2026-09-03 05:22:58'),(8,4,'en','Yonex Astrox 100 ZZ','Attacking badminton racket for advanced players.','An attacking badminton racket designed for advanced players.','Yonex Astrox 100 ZZ | ZoSan','Official Yonex Astrox 100 ZZ.','2026-09-03 05:22:58','2026-09-03 05:22:58'),(9,5,'vi','Yonex Nanoflare 1000 Z','Vợt cầu lông thiên tốc độ và phản tạt.','Vợt cầu lông dành cho lối chơi nhanh và phản tạt.','Yonex Nanoflare 1000 Z | ZoSan','Yonex Nanoflare 1000 Z chính hãng.','2026-09-03 05:22:58','2026-09-03 05:22:58'),(10,5,'en','Yonex Nanoflare 1000 Z','Speed-oriented badminton racket.','A speed-oriented badminton racket designed for quick handling.','Yonex Nanoflare 1000 Z | ZoSan','Official Yonex Nanoflare 1000 Z.','2026-09-03 05:22:58','2026-09-03 05:22:58'),(11,6,'vi','Victor Thruster Ryuga II Pro','Vợt cầu lông thiên công với cảm giác đầm tay.','Mẫu vợt thiên công dành cho người chơi nâng cao.','Victor Thruster Ryuga II Pro | ZoSan','Victor Thruster Ryuga II Pro chính hãng.','2026-09-03 05:22:58','2026-09-03 05:22:58'),(12,6,'en','Victor Thruster Ryuga II Pro','Power-oriented badminton racket.','A power-oriented racket for advanced badminton players.','Victor Thruster Ryuga II Pro | ZoSan','Official Victor Thruster Ryuga II Pro.','2026-09-03 05:22:58','2026-09-03 05:22:58'),(13,7,'vi','Yonex Power Cushion 65 Z3','Giày cầu lông hỗ trợ ổn định và bám sân.','Giày cầu lông cho khả năng ổn định và di chuyển nhanh.','Yonex Power Cushion 65 Z3 | ZoSan','Yonex Power Cushion 65 Z3 chính hãng.','2026-09-03 05:22:58','2026-09-03 05:22:58'),(14,7,'en','Yonex Power Cushion 65 Z3','Badminton shoe with stability and court grip.','A badminton shoe designed for stability and quick court movement.','Yonex Power Cushion 65 Z3 | ZoSan','Official Yonex Power Cushion 65 Z3.','2026-09-03 05:22:58','2026-09-03 05:22:58'),(15,8,'vi','Victor A970 Nitro Lite','Giày cầu lông nhẹ và linh hoạt.','Giày cầu lông dành cho di chuyển tốc độ cao.','Victor A970 Nitro Lite | ZoSan','Victor A970 Nitro Lite chính hãng.','2026-09-03 05:22:58','2026-09-03 05:22:58'),(16,8,'en','Victor A970 Nitro Lite','Lightweight and flexible badminton shoe.','A lightweight badminton shoe for fast movement.','Victor A970 Nitro Lite | ZoSan','Official Victor A970 Nitro Lite.','2026-09-03 05:22:58','2026-09-03 05:22:58'),(17,9,'vi','Yonex Power Cushion Socks','Tất thể thao hỗ trợ vận động và chơi cầu lông.','Tất thể thao đa dụng cho cầu lông và tập luyện.','Yonex Power Cushion Socks | ZoSan','Tất thể thao Yonex chính hãng.','2026-09-03 05:22:58','2026-09-03 05:22:58'),(18,9,'en','Yonex Power Cushion Socks','Sports socks for badminton and training.','Comfortable sports socks for badminton and everyday training.','Yonex Power Cushion Socks | ZoSan','Official Yonex sports socks.','2026-09-03 05:22:58','2026-09-03 05:22:58'),(19,10,'vi','Li-Ning Axforce 100','Vợt cầu lông thiên công dành cho người chơi nâng cao.','Vợt cầu lông thiên công phù hợp cho lối đánh mạnh.','Li-Ning Axforce 100 | ZoSan','Li-Ning Axforce 100 chính hãng.','2026-09-03 05:22:58','2026-09-03 05:22:58'),(20,10,'en','Li-Ning Axforce 100','Power-oriented badminton racket.','A powerful attacking badminton racket for advanced players.','Li-Ning Axforce 100 | ZoSan','Official Li-Ning Axforce 100.','2026-09-03 05:22:58','2026-09-03 05:22:58'),(1050,150,'vi','Vợt cầu lông VNB V88 xanh chính hãng','','Pro V88 Xanh nổi trội là phiên bản mới vừa được ra VNB cho ra mắt vào tháng 7 năm 2022 hướng đến người chơi yêu thích lối đánh tấn công.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1051,151,'vi','Vợt cầu lông VNB V88 cam chính hãng','','V88 là bản nâng cấp từ V200, nhắm đến là người chơi cầu lông có kinh nghiệm trên 1 năm, người chơi phổ thông, chơi để rèn luyện và duy trì sức khỏe. Đảm bảo chất lượng tốt, ngoại hình ấn tượng, hợp lí về giá cả, V88 đã đáp ứng khá đầy đủ nhu cầu của người chơi về một cây vợt giá rẻ dành cho người chơi có kinh nghiệm, cho người theo lối chơi thiên công thích đập cầu ấp đảo hay người muốn tập nhiều hơn về lực cổ tay.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1052,152,'vi','Vợt cầu lông VNB Carbon Training 150g chính hãng','','Với VNB Carbon Training 150g, độ nặng đầu của vợt giúp cổ tay người chơi có độ gập phù hợp, lực tay người chơi được dồn về cổ tay nhiều hơn. Từ đó, cánh tay người chơi được tập cả về sức bền cơ lần lực cổ tay mà không phải dùng nhiều sức căng cơ không cần thiết. Như vậy, hiệu quả tập luyện được cao hơn, nâng cao cả sức bền lẫn lực tay cho người chơi.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1053,153,'vi','Vợt Cầu Lông Victor DriveX 12 O Zheng Siwei','','Vợt Cầu Lông Victor DriveX 12 O Zheng Siwei là siêu phẩm công thủ toàn diện được thiết kế riêng cho tay vợt hàng đầu thế giới Zheng Siwei (ZSW) sở hữu thiết kế ấn tượng với gam màu cam chủ đạo.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1054,154,'vi','Vợt cầu lông VNB TC88B chính hãng','','Không ngừng tìm tòi và phát triển, thương hiệu VNB Sports đến từ Việt Nam vừa cho ra mắt Vợt cầu lông VNB TC88B hướng đến lối chơi toàn diện, công ngon thủ tốt.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1055,155,'vi','Vợt cầu lông VNB TC88C chính hãng','','Vợt cầu lông VNB TC88C chính hãng có trọng lượng 3U nổi trội cho lối chơi toàn diện, công ngon thủ tốt và yêu cầu trình độ Trung Bình+ trở lên mới kham nổi đấy nhé!',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1056,156,'vi','Vợt cầu lông VNB V200i Hồng chính hãng','','Vợt cầu lông VNB V200i Hồng với thiết kế khá nữ tính kết hợp cùng tông màu nổi bật hứa hẹn sẽ làm các bạn nữ lông thủ chết mê ngay từ cái nhìn đầu tiên đi cùng đó với thông số 75g cùng độ nặng đầu 300mm thích hợp dành cho những người mới tập chơi.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1057,157,'vi','Vợt cầu lông VNB V200 Đỏ chính hãng','','Đối với bất kì ai khi mới bắt đầu tham gia chơi cầu lông dù là nâng cao sức khỏe, chơi vì đam mê hay mong muốn theo đuổi con đường thi đấu cầu lông chuyên nghiệp đều cần cho mình một cây vợt phù hợp. Nhưng không phải ai ngay từ đầu cũng định hướng được lối đánh của mình. Tất cả đều phải trải qua khoảng thời gian tìm hiểu, luyện tập thường xuyên để từ từ biết được mình hợp với lối đánh nào, dòng vợt nào. VNB tự hào mang đến cho bạn một cây vợt được thiết kế từ chính những kinh nghiệm đúc kết và trải nghiệm thực tế để cho ra vợt cầu lông VNB V200.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1058,158,'vi','Vợt cầu lông VNB V200 Xanh chính hãng','','Cũng như vợt cầu lông VNB V200 Đỏ, đối tượng mà V200 Xanh nhắm đến là người mới bắt đầu chơi cầu lông, người chơi phổ thông, chơi để rèn luyện và duy trì sức khỏe. Đảm bảo chất lượng tốt, ngoại hình ấn tượng, hợp lí về giá cả, V200 Xanh đã đáp ứng khá đầy đủ nhu cầu của người chơi về một cây vợt dành cho người mới bắt đầu, cho người theo lối chơi thiên công thích đập cầu ấp đảo hay người muốn tập nhiều hơn về lực cổ tay.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1059,159,'vi','Cặp vợt cầu lông Kumpoo trẻ em Poping Candy chính hãng','','Cặp vợt cầu lông Kumpoo trẻ em Popping Candy chính hãng là lựa chọn được thiết kế dành riêng cho các bé đang trong giai đoạn làm quen với bộ môn cầu lông. Sở hữu kích thước gọn nhẹ cùng chiều dài chỉ 580 mm.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1060,160,'vi','Vợt cầu lông Felet Arcana','','Vợt cầu lông Felet Arcana là mẫu vợt hướng đến sự cân bằng giữa tốc độ xử lý và khả năng kiểm soát, phù hợp với người chơi đang tìm kiếm một cây vợt có cảm giác đánh ổn định và dễ làm quen.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1061,161,'vi','Vợt cầu lông Victor Auraspeed 3200','','Vợt cầu lông Victor Auraspeed 3200 thuộc dòng Auraspeed của Victor, được định hướng cho lối chơi tốc độ với khả năng vung vợt nhanh và phản hồi cầu nhạy. Sản phẩm sử dụng cấu tạo Graphite + Resin cho cả khung và đũa vợt, kết hợp cùng thiết kế cân bằng để tạo cảm giác linh hoạt trong quá trình xử lý cầu.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1062,162,'vi','Vợt cầu lông Taro Warrior\'s Force VTR01-2601 chính hãng','','Vợt cầu lông Taro Warrior\'s Force VTR01-2601 lấy cảm hứng từ hình ảnh những chiến binh mạnh mẽ, thể hiện tinh thần quyết đoán và chủ động trên sân cầu. Mẫu vợt nổi bật với tông màu đen bạc kết hợp các đường nét đồ họa sắc sảo trên khung và thân vợt, tạo nên diện mạo thể thao, cá tính và mạnh mẽ.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1063,163,'vi','Vợt cầu lông Taro Blaze Hunter VTR01-2602 chính hãng','','Vợt cầu lông Taro Blaze Hunter VTR01-2602 hướng đến người chơi phong trào và trình độ trung cấp đang tìm kiếm một mẫu vợt có thiên hướng tấn công nhưng không quá nặng tay.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1064,164,'vi','Vợt cầu lông Taro Aura Zenith VTR01-2608 chính hãng','','Vợt cầu lông Taro Aura Zenith VTR01-2608 gây ấn tượng với diện mạo hiện đại, các đường nét được hoàn thiện gọn gàng và mang phong cách thể thao. Mẫu vợt sử dụng Carbon Fiber, trọng lượng 4U cùng điểm cân bằng 295 ± 2 mm, tạo cảm giác cầm tương đối cân đối và dễ thao tác.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1065,165,'vi','Vợt cầu lông Victor Auraspeed 100X TD','','Vợt cầu lông Victor Auraspeed 100X TD là mẫu vợt thuộc dòng Auraspeed, nổi bật với định hướng tốc độ, phản tạt và khả năng xử lý cầu linh hoạt. Sản phẩm mang thiết kế lấy cảm hứng từ phong cách Takedown (TD), thể hiện tinh thần mạnh mẽ, dứt khoát và chủ động gây áp lực trong những pha cầu tốc độ cao.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1066,166,'vi','Vợt cầu lông Felet Tai-G Comfort chính hãng','','Vợt cầu lông Felet Tai-G Comfort là mẫu vợt được phát triển theo hướng dễ chơi, linh hoạt và tạo cảm giác thoải mái hơn trong quá trình thi đấu.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1067,167,'vi','Vợt cầu lông Felet Neo 722','','Vợt cầu lông Felet Neo 722 là mẫu vợt cầu lông được phát triển theo hướng cân bằng giữa độ linh hoạt, cảm giác cầu và hiệu suất thi đấu, phù hợp với nhu cầu sử dụng đa dạng của người chơi phong trào.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1068,168,'vi','Vợt cầu lông Felet Lavender Bloom chính hãng','','Lấy cảm hứng từ sắc tím đặc trưng của hoa lavender, vợt cầu lông Felet Lavender Bloom mang đến diện mạo nhẹ nhàng và có phần thanh lịch hơn so với những mẫu vợt thể thao thiên về màu sắc mạnh.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1069,169,'vi','Vợt cầu lông Felet Jade Bloom chính hãng','','Mang sắc trắng kết hợp xanh jade, vợt cầu lông Felet Jade Bloom tạo ấn tượng với diện mạo trẻ trung nhưng không quá cầu kỳ. Cách phối màu nhẹ nhàng giúp cây vợt có vẻ ngoài thanh thoát, phù hợp với người chơi yêu thích phong cách thể thao hiện đại và muốn tạo điểm nhấn riêng trên sân.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1070,170,'vi','Vợt cầu lông Felet Crystal Bloom chính hãng','','Vợt cầu lông Felet Crystal Bloom sở hữu diện mạo trẻ trung với sắc trắng làm tông màu chủ đạo, kết hợp cùng các chi tiết xanh dương và đen để tạo điểm nhấn trên thân và khung vợt.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1071,171,'vi','Vợt cầu lông Felet Cherry Bloom chính hãng','','Vợt cầu lông Felet Cherry Bloom thuộc dòng Moderate của Felet, hướng đến người chơi trình độ cơ bản đến trung bình đang muốn cải thiện kỹ thuật và khả năng kiểm soát cầu.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1072,172,'vi','Vợt cầu lông Hundred Nitrix 80 Bullet chính hãng','','Vợt cầu lông Hundred Nitrix 80 Bullet là mẫu vợt được thương hiệu Hundred ra mắt vào tháng 8/2026, hướng đến người chơi theo đuổi lối đánh tấn công tốc độ cao. Cây vợt sở hữu diện mạo nổi bật với tông xanh chủ đạo, tạo cảm giác mạnh mẽ, hiện đại và phù hợp với tinh thần tốc độ mà dòng Nitrix 80 Bullet hướng đến.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1073,173,'vi','Vợt cầu lông Kumpoo QF-13','','Vợt cầu lông Kumpoo QF-13 thuộc dòng QF Series của Kumpoo, được phát triển theo định hướng dễ sử dụng, linh hoạt và phù hợp với người đang xây dựng nền tảng kỹ thuật.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1074,174,'vi','Vợt cầu lông Kumpoo QF-12','','Vợt cầu lông Kumpoo QF-12 mang phong cách thiết kế lấy cảm hứng từ ba hình tượng sóng, gió và lửa, gợi nên tinh thần chuyển động mềm mại nhưng vẫn đầy sức mạnh trong từng pha cầu.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1075,175,'vi','Vợt cầu lông Kumpoo Ride The Wind S - Xám chính hãng','','Vợt cầu lông Kumpoo Ride The Wind S - Xám mang đến diện mạo hiện đại với gam xám làm chủ đạo, tạo cảm giác gọn gàng và có phần mạnh mẽ ngay từ cái nhìn đầu tiên.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1076,176,'vi','Vợt cầu lông Kumpoo AK7 II chính hãng','','Vợt cầu lông Kumpoo AK7 II là mẫu vợt thiên công dành cho những người chơi thích cảm giác làm chủ nhịp cầu và tạo sức ép bằng những pha xử lý dứt khoát.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1077,177,'vi','Vợt cầu lông Kumpoo Pines II','','Vợt cầu lông Kumpoo Pines II là mẫu vợt được xây dựng theo phong cách thiên công, hướng đến những pha xử lý chủ động và khả năng duy trì sức ép trong trận đấu.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1078,178,'vi','Vợt cầu lông Kumpoo Dream','','Vợt cầu lông Kumpoo Dream mang đến diện mạo trẻ trung với hai phiên bản trắng và hồng pastel, lấy cảm hứng từ hình ảnh hoa trà trắng cùng những cánh bướm bạc.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1079,179,'vi','Vợt cầu lông Kumpoo QF-10','','Vợt cầu lông Kumpoo QF-10 mang đến diện mạo trẻ trung nhưng vẫn giữ được nét thanh lịch nhờ cách phối màu tinh tế và cảm hứng thiết kế hiện đại.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1080,180,'vi','Vợt cầu lông Kumpoo Lorie 10','','Vợt cầu lông Kumpoo Lorie 10 mang đến một nét chấm phá đầy nữ tính trong bộ sưu tập của Kumpoo khi lấy cảm hứng từ váy Lolita và những chiếc nơ ren, kết hợp cùng gam màu pastel ngọt ngào.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1081,181,'vi','Vợt cầu lông Kumpoo Shuriken Pro','','Vợt cầu lông Kumpoo Shuriken Pro lấy cảm hứng từ hình ảnh phi tiêu Shuriken của Nhật Bản, nổi bật với diện mạo mạnh mẽ, cá tính và đậm chất chiến đấu.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1082,182,'vi','Vợt cầu lông Kumpoo Kunai Pro chính hãng','','Vợt cầu lông Kumpoo Kunai Pro đến từ thương hiệu Kumpoo, gây ấn tượng với thiết kế đen cam cực chiến, tái hiện hình ảnh mang hơi thở của những chiến binh mạnh mẽ, đầy tinh thần tấn công.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1083,183,'vi','Vợt cầu lông Kumpoo Blue Dome chính hãng','','Vợt cầu lông Kumpoo Blue Dome gây ấn tượng với phối màu trắng và tím nhạt, tạo diện mạo hiện đại, nhẹ nhàng nhưng vẫn giữ được tinh thần thể thao.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1084,184,'vi','Vợt cầu lông Kumpoo White Dew chính hãng','','Vợt cầu lông Kumpoo White Dew sở hữu vẻ ngoài thanh lịch với sự kết hợp giữa hai gam trắng và hồng, tạo cảm giác nhẹ nhàng nhưng vẫn giữ được nét trẻ trung, năng động.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1085,185,'vi','Vợt cầu lông Kumpoo Peach Blossom chính hãng','','Vợt cầu lông Kumpoo Peach Blossom nổi bật với thiết kế trắng/hồng lấy cảm hứng từ hoa đào, tạo cảm giác trẻ trung và thanh lịch khi sử dụng trên sân.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1086,186,'vi','Vợt cầu lông Kumpoo Wintersweet chính hãng','','Vợt cầu lông Kumpoo Wintersweet gây chú ý bởi sự kết hợp giữa cấu hình thiên về công thủ toàn diện và thiết kế mang cảm hứng Á Đông. Sắc đen – trắng chủ đạo cùng họa tiết nghệ thuật lấy cảm hứng từ hoa mai mùa đông tạo cho cây vợt diện mạo trầm, thanh lịch và khác biệt so với những mẫu vợt thể thao sử dụng màu sắc nổi bật.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1087,187,'vi','Vợt cầu lông Kumpoo B.DUCK Cute','','Vợt cầu lông Kumpoo B.DUCK Cute là phiên bản hợp tác giữa Kumpoo và B.Duck, hướng đến người chơi phong trào yêu thích sự kết hợp giữa hiệu năng thi đấu và phong cách cá nhân.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1088,188,'vi','Vợt cầu lông Kumpoo MC77 - Xanh lá chính hãng','','Vợt cầu lông Kumpoo MC77 - Xanh lá thuộc dòng MC-Series của Kumpoo, hướng đến người mới bắt đầu và người chơi phong trào cần một cây vợt dễ làm quen, ổn định và có khả năng đáp ứng nhiều tình huống trên sân.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1089,189,'vi','Vợt cầu lông Kumpoo KZ-10','','Vợt cầu lông Kumpoo KZ-10 hướng đến lối chơi công thủ toàn diện, dành cho người chơi phong trào muốn một cây vợt có thể theo sát nhịp độ trận đấu và xử lý linh hoạt ở nhiều tình huống.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1090,190,'vi','Vợt cầu lông Kumpoo Flower Dance Pro chính hãng','','Vợt cầu lông Kumpoo Flower Dance Pro là mẫu vợt hướng đến người chơi yêu thích cảm giác nhẹ tay, linh hoạt và dễ xử lý. Cây vợt gây ấn tượng với phong cách thiết kế nữ tính khi kết hợp tone hồng – trắng, họa tiết hoa pastel và lớp sơn nhám, tạo diện mạo thanh lịch nhưng vẫn nổi bật trên sân.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1091,191,'vi','Vợt Cầu Lông Victor Thruster Ryuga II Pro CO26 | Victor China Open 2026','','Vợt Cầu Lông Victor Thruster Ryuga II Pro CO26 | Victor China Open 2026 là phiên bản đặc biệt được VICTOR ra mắt nhân dịp China Open 2026, mang trong mình dấu ấn của một trong những giải đấu cầu lông danh giá nhất thế giới.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1092,192,'vi','Vợt cầu lông Hundred Nano Neo 7000','','Vợt cầu lông Hundred Nano Neo 7000 sở hữu thiết kế thể thao mạnh mẽ với những đường nét góc cạnh, mang đến vẻ ngoài hiện đại và đầy năng lượng.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1093,193,'vi','Vợt cầu lông Hundred Predator 84 Extreme - Xanh lục/xám đậm chính hãng','','Vợt cầu lông Hundred Predator 84 Extreme - Xanh lục/xám đậm là lựa chọn dành cho những người chơi muốn gia tăng sức mạnh trong từng pha tấn công.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1094,194,'vi','Vợt cầu lông Hundred Nitrix 10','','Vợt cầu lông Hundred Nitrix 10 là mẫu vợt thuộc dòng Nitrix của Hundred, được phát triển dành cho người chơi theo đuổi lối đánh tấn công mạnh mẽ nhưng vẫn mong muốn một cây vợt dễ làm quen và khai thác sức mạnh hiệu quả.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1095,195,'vi','Vợt cầu lông Apacs Pro Commander 6.4 New chính hãng','','Vợt cầu lông Apacs Pro Commander 6.4 New là mẫu vợt được định hướng cho lối chơi tấn công, nổi bật với thiết kế mạnh mẽ cùng cấu trúc khung và thân vợt sử dụng vật liệu carbon.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1096,196,'vi','Vợt cầu lông Forza Precision TI-X1 chính hãng','','Vợt cầu lông Forza Precision TI-X1 sở hữu cấu hình thân dẻo (Flexible) và trọng tâm nhẹ đầu (Head Light), phù hợp với người chơi ưu tiên khả năng xử lý nhanh và sự linh hoạt trong các pha cầu.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1097,197,'vi','Vợt cầu lông Forza Precision 72F chính hãng','','Vợt cầu lông Forza Precision 72F là mẫu vợt thuộc dòng Precision của FZ FORZA, được phát triển với trọng tâm là tốc độ xử lý, khả năng điều khiển và độ chính xác trong từng pha cầu.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1098,198,'vi','Vợt cầu lông Forza HT Power 30-V2 chính hãng','','Vợt cầu lông Forza HT Power 30-V2 là mẫu vợt thuộc dòng HT Power của FZ FORZA, hướng đến người chơi mới bắt đầu và lông thủ trình độ trung cấp đang tìm kiếm một cây vợt có khả năng hỗ trợ tốt cho lối chơi công thủ toàn diện.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(1099,199,'vi','Vợt cầu lông Forza Precision TI-X5 chính hãng','','Vợt cầu lông Forza Precision TI-X5 sở hữu phối màu hồng nhạt kết hợp cùng các chi tiết màu đen hiện đại, tạo nên diện mạo trẻ trung nhưng vẫn giữ được nét mạnh mẽ của một cây vợt thể thao.',NULL,NULL,'2026-09-24 08:37:55','2026-09-24 08:37:55');
/*!40000 ALTER TABLE `product_translations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `product_variant_option_values`
--

DROP TABLE IF EXISTS `product_variant_option_values`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `product_variant_option_values` (
  `variant_id` int unsigned NOT NULL,
  `option_value_id` int unsigned NOT NULL,
  PRIMARY KEY (`variant_id`,`option_value_id`),
  KEY `idx_variant_option_value` (`option_value_id`),
  CONSTRAINT `fk_variant_option_value` FOREIGN KEY (`option_value_id`) REFERENCES `product_option_values` (`option_value_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_variant_option_variant` FOREIGN KEY (`variant_id`) REFERENCES `product_variants` (`variant_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `product_variant_option_values`
--

LOCK TABLES `product_variant_option_values` WRITE;
/*!40000 ALTER TABLE `product_variant_option_values` DISABLE KEYS */;
INSERT INTO `product_variant_option_values` VALUES (1,1),(2,1),(3,1),(4,1),(5,2),(1,3),(2,4),(5,4),(3,5),(4,6),(6,7),(7,7),(8,7),(9,8),(6,9),(7,10),(9,10),(8,11),(10,13),(11,13),(12,13),(13,14),(10,15),(11,16),(13,16),(12,17),(14,19),(16,19),(15,20),(14,21),(15,21),(16,22),(17,23),(19,23),(18,24),(17,25),(18,25),(19,26),(20,27),(22,27),(21,28),(20,29),(21,29),(22,30),(23,31),(24,31),(25,31),(26,32),(23,33),(24,34),(25,35),(26,36),(27,38),(28,38),(29,38),(30,39),(27,40),(28,41),(29,42),(30,43),(31,44),(32,44),(33,45),(34,45),(31,46),(32,47),(33,47),(34,48),(35,49),(37,49),(36,50),(35,51),(36,51),(37,52);
/*!40000 ALTER TABLE `product_variant_option_values` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `product_variants`
--

DROP TABLE IF EXISTS `product_variants`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `product_variants` (
  `variant_id` int unsigned NOT NULL AUTO_INCREMENT,
  `product_id` int unsigned NOT NULL,
  `sku` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `barcode` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `variant_name` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `price` decimal(12,2) NOT NULL DEFAULT '0.00',
  `compare_at_price` decimal(12,2) DEFAULT NULL,
  `cost_price` decimal(12,2) DEFAULT NULL,
  `reserved_quantity` int NOT NULL DEFAULT '0',
  `low_stock_threshold` int NOT NULL DEFAULT '5',
  `weight_gram` int DEFAULT NULL,
  `length_cm` decimal(8,2) DEFAULT NULL,
  `width_cm` decimal(8,2) DEFAULT NULL,
  `height_cm` decimal(8,2) DEFAULT NULL,
  `image_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_default` tinyint(1) NOT NULL DEFAULT '0',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`variant_id`),
  UNIQUE KEY `uq_variant_sku` (`sku`),
  UNIQUE KEY `uq_variant_barcode` (`barcode`),
  KEY `idx_variant_product` (`product_id`),
  KEY `idx_variant_active` (`is_active`),
  CONSTRAINT `fk_variant_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`product_id`) ON DELETE CASCADE,
  CONSTRAINT `chk_variant_price` CHECK ((`price` >= 0))
) ENGINE=InnoDB AUTO_INCREMENT=134 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `product_variants`
--

LOCK TABLES `product_variants` WRITE;
/*!40000 ALTER TABLE `product_variants` DISABLE KEYS */;
INSERT INTO `product_variants` VALUES (1,1,'ADP4-WB-40','893000000001','White / Black - 40',4990000.00,5490000.00,3250000.00,0,5,540,35.00,22.00,13.00,'/uploads/products/adidas-adizero-adios-pro-4/1.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(2,1,'ADP4-WB-41','893000000002','White / Black - 41',4990000.00,5490000.00,3250000.00,0,5,550,35.00,22.00,13.00,'/uploads/products/adidas-adizero-adios-pro-4/1.png',1,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(3,1,'ADP4-WB-42','893000000003','White / Black - 42',4990000.00,5490000.00,3250000.00,1,5,560,35.00,22.00,13.00,'/uploads/products/adidas-adizero-adios-pro-4/1.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(4,1,'ADP4-WB-43','893000000004','White / Black - 43',4990000.00,5490000.00,3250000.00,0,5,570,35.00,22.00,13.00,'/uploads/products/adidas-adizero-adios-pro-4/1.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(5,1,'ADP4-WR-41','893000000005','White / Red - 41',4990000.00,5490000.00,3250000.00,0,5,550,35.00,22.00,13.00,'/uploads/products/adidas-adizero-adios-pro-4/2.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(6,2,'UB5-W-40','893000000006','White - 40',4290000.00,4790000.00,2800000.00,0,5,650,35.00,22.00,13.00,'/uploads/products/adidas-ultraboost-5/1.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(7,2,'UB5-W-41','893000000007','White - 41',4290000.00,4790000.00,2800000.00,0,5,660,35.00,22.00,13.00,'/uploads/products/adidas-ultraboost-5/1.png',1,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(8,2,'UB5-W-42','893000000008','White - 42',4290000.00,4790000.00,2800000.00,0,5,670,35.00,22.00,13.00,'/uploads/products/adidas-ultraboost-5/1.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(9,2,'UB5-B-41','893000000009','Black - 41',4290000.00,4790000.00,2800000.00,0,5,660,35.00,22.00,13.00,'/uploads/products/adidas-ultraboost-5/2.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(10,3,'PEG41-WB-40','893000000010','White / Black - 40',3290000.00,3690000.00,2100000.00,0,5,610,35.00,22.00,13.00,'/uploads/products/nike-pegasus-41/1.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(11,3,'PEG41-WB-41','893000000011','White / Black - 41',3290000.00,3690000.00,2100000.00,0,5,620,35.00,22.00,13.00,'/uploads/products/nike-pegasus-41/1.png',1,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(12,3,'PEG41-WB-42','893000000012','White / Black - 42',3290000.00,3690000.00,2100000.00,0,5,630,35.00,22.00,13.00,'/uploads/products/nike-pegasus-41/1.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(13,3,'PEG41-BW-41','893000000013','Black / White - 41',3290000.00,3690000.00,2100000.00,0,5,620,35.00,22.00,13.00,'/uploads/products/nike-pegasus-41/2.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(14,4,'YON-AX100ZZ-4UG5','893000000014','4U / G5',5190000.00,5790000.00,3500000.00,0,3,88,68.00,23.00,3.00,'/uploads/products/yonex-astrox-100-zz/1.png',1,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(15,4,'YON-AX100ZZ-3UG5','893000000015','3U / G5',5190000.00,5790000.00,3500000.00,0,3,93,68.00,23.00,3.00,'/uploads/products/yonex-astrox-100-zz/1.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(16,4,'YON-AX100ZZ-4UG4','893000000016','4U / G4',5190000.00,5790000.00,3500000.00,0,3,88,68.00,23.00,3.00,'/uploads/products/yonex-astrox-100-zz/2.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(17,5,'YON-NF1000Z-4UG5','893000000017','4U / G5',4990000.00,5490000.00,3300000.00,0,3,88,68.00,23.00,3.00,'/uploads/products/yonex-nanoflare-1000-z/1.png',1,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(18,5,'YON-NF1000Z-5UG5','893000000018','5U / G5',4990000.00,5490000.00,3300000.00,0,3,83,68.00,23.00,3.00,'/uploads/products/yonex-nanoflare-1000-z/1.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(19,5,'YON-NF1000Z-4UG4','893000000019','4U / G4',4990000.00,5490000.00,3300000.00,0,3,88,68.00,23.00,3.00,'/uploads/products/yonex-nanoflare-1000-z/2.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(20,6,'VIC-RYUGA2-4UG5','893000000020','4U / G5',4590000.00,5190000.00,3000000.00,0,3,89,68.00,23.00,3.00,'/uploads/products/victor-thruster-ryuga-ii-pro/1.png',1,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(21,6,'VIC-RYUGA2-3UG5','893000000021','3U / G5',4590000.00,5190000.00,3000000.00,0,3,94,68.00,23.00,3.00,'/uploads/products/victor-thruster-ryuga-ii-pro/1.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(22,6,'VIC-RYUGA2-4UG4','893000000022','4U / G4',4590000.00,5190000.00,3000000.00,0,3,89,68.00,23.00,3.00,'/uploads/products/victor-thruster-ryuga-ii-pro/2.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(23,7,'YON-65Z3-WR-39','893000000023','White / Red - 39',2890000.00,3290000.00,1850000.00,0,5,650,35.00,22.00,13.00,'/uploads/products/yonex-power-cushion-65-z3/1.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(24,7,'YON-65Z3-WR-40','893000000024','White / Red - 40',2890000.00,3290000.00,1850000.00,0,5,660,35.00,22.00,13.00,'/uploads/products/yonex-power-cushion-65-z3/1.png',1,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(25,7,'YON-65Z3-WR-41','893000000025','White / Red - 41',2890000.00,3290000.00,1850000.00,0,5,670,35.00,22.00,13.00,'/uploads/products/yonex-power-cushion-65-z3/1.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(26,7,'YON-65Z3-WN-42','893000000026','White / Navy - 42',2890000.00,3290000.00,1850000.00,0,5,680,35.00,22.00,13.00,'/uploads/products/yonex-power-cushion-65-z3/2.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(27,8,'VIC-A970-WB-39','893000000027','White / Black - 39',2390000.00,2790000.00,1500000.00,0,5,610,35.00,22.00,13.00,'/uploads/products/victor-a970-nitro-lite/1.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(28,8,'VIC-A970-WB-40','893000000028','White / Black - 40',2390000.00,2790000.00,1500000.00,0,5,620,35.00,22.00,13.00,'/uploads/products/victor-a970-nitro-lite/1.png',1,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(29,8,'VIC-A970-WB-41','893000000029','White / Black - 41',2390000.00,2790000.00,1500000.00,0,5,630,35.00,22.00,13.00,'/uploads/products/victor-a970-nitro-lite/1.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(30,8,'VIC-A970-BR-42','893000000030','Black / Red - 42',2390000.00,2790000.00,1500000.00,0,5,640,35.00,22.00,13.00,'/uploads/products/victor-a970-nitro-lite/2.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(31,9,'YON-PCS-W-M','893000000031','White - M',189000.00,229000.00,95000.00,0,5,70,20.00,10.00,3.00,'/uploads/products/yonex-power-cushion-socks/1.png',1,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(32,9,'YON-PCS-W-L','893000000032','White - L',189000.00,229000.00,95000.00,0,5,75,20.00,10.00,3.00,'/uploads/products/yonex-power-cushion-socks/1.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(33,9,'YON-PCS-B-L','893000000033','Black - L',189000.00,229000.00,95000.00,0,5,75,20.00,10.00,3.00,'/uploads/products/yonex-power-cushion-socks/2.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(34,9,'YON-PCS-B-XL','893000000034','Black - XL',189000.00,229000.00,95000.00,0,5,80,20.00,10.00,3.00,'/uploads/products/yonex-power-cushion-socks/2.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(35,10,'LN-AX100-4US1','893000000035','4U / S1',4290000.00,4790000.00,2750000.00,0,3,88,68.00,23.00,3.00,'/uploads/products/li-ning-axforce-100/1.png',1,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(36,10,'LN-AX100-3US1','893000000036','3U / S1',4290000.00,4790000.00,2750000.00,0,3,93,68.00,23.00,3.00,'/uploads/products/li-ning-axforce-100/1.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(37,10,'LN-AX100-4US2','893000000037','4U / S2',4290000.00,4790000.00,2750000.00,0,3,88,68.00,23.00,3.00,'/uploads/products/li-ning-axforce-100/2.png',0,1,'2026-09-03 05:22:58','2026-09-03 05:22:58'),(100,150,'ZSN-523DA93A938E',NULL,'Mặc định',638000.00,765600.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(101,151,'ZSN-2C720AFB6E1C',NULL,'Mặc định',638000.00,765600.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(102,152,'ZSN-231474A1A4A2',NULL,'Mặc định',698000.00,837600.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(103,154,'ZSN-8E43CC5E4865',NULL,'Mặc định',799000.00,958800.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(104,155,'ZSN-9CA929BC4B88',NULL,'Mặc định',799000.00,958800.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(105,156,'ZSN-AF0A6AAE9B18',NULL,'Mặc định',529000.00,634800.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(106,157,'ZSN-CCB3078900A7',NULL,'Mặc định',529000.00,634800.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(107,158,'ZSN-0FD831C6AB9E',NULL,'Mặc định',529000.00,634800.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(108,159,'ZSN-0F6DD1A99CA1',NULL,'Mặc định',850000.00,1020000.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(109,162,'ZSN-503338F8AD4D',NULL,'Mặc định',580000.00,696000.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(110,163,'ZSN-287199DDE1BC',NULL,'Mặc định',580000.00,696000.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(111,164,'ZSN-A90A95AFDEDA',NULL,'Mặc định',580000.00,696000.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(112,166,'ZSN-4AC56FB5477E',NULL,'Mặc định',2550000.00,3060000.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(113,168,'ZSN-A0AE4C6085CD',NULL,'Mặc định',699000.00,838800.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(114,169,'ZSN-50E8DA081AB8',NULL,'Mặc định',699000.00,838800.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(115,170,'ZSN-5400661D5CED',NULL,'Mặc định',699000.00,838800.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(116,171,'ZSN-C732651BBB6B',NULL,'Mặc định',699000.00,838800.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(117,172,'ZSN-5A73C4D138ED',NULL,'Mặc định',3799000.00,4558800.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(118,175,'ZSN-9C0D1C1A3A18',NULL,'Mặc định',1500000.00,1800000.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(119,176,'ZSN-EBCB79A1121A',NULL,'Mặc định',790000.00,948000.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(120,182,'ZSN-AB12A2C1AA38',NULL,'Mặc định',690000.00,828000.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(121,183,'ZSN-FC0C3FF74FDA',NULL,'Mặc định',859000.00,1030800.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(122,184,'ZSN-62692E8BEF02',NULL,'Mặc định',859000.00,1030800.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(123,185,'ZSN-BFCA11C9EF41',NULL,'Mặc định',859000.00,1030800.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(124,186,'ZSN-7855F0925C1A',NULL,'Mặc định',899000.00,1078800.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(125,188,'ZSN-318E3CD2F3EB',NULL,'Mặc định',729000.00,874800.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(126,190,'ZSN-B9B37E14AE56',NULL,'Mặc định',690000.00,828000.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(127,191,'ZSN-C2AE8D0E6450',NULL,'Mặc định',4350000.00,5220000.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(128,193,'ZSN-56191AFE87ED',NULL,'Mặc định',1290000.00,1548000.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(129,195,'ZSN-EA71AD0D93FA',NULL,'Mặc định',1879000.00,2254800.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(130,196,'ZSN-52016354D697',NULL,'Mặc định',1450000.00,1740000.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(131,197,'ZSN-E1722195884F',NULL,'Mặc định',1500000.00,1800000.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(132,198,'ZSN-45651CC15316',NULL,'Mặc định',1500000.00,1800000.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55'),(133,199,'ZSN-FA23E01FEC75',NULL,'Mặc định',1900000.00,2280000.00,NULL,0,5,NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-24 08:37:55','2026-09-24 08:37:55');
/*!40000 ALTER TABLE `product_variants` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `products`
--

DROP TABLE IF EXISTS `products`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `products` (
  `product_id` int unsigned NOT NULL AUTO_INCREMENT,
  `category_id` int unsigned NOT NULL,
  `brand_id` int unsigned DEFAULT NULL,
  `product_name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `product_slug` varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sku_prefix` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `short_description` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `description` longtext COLLATE utf8mb4_unicode_ci,
  `base_price` decimal(12,2) NOT NULL DEFAULT '0.00',
  `compare_at_price` decimal(12,2) DEFAULT NULL,
  `cost_price` decimal(12,2) DEFAULT NULL,
  `currency` char(3) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'VND',
  `status` enum('draft','active','out_of_stock','archived') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft',
  `is_featured` tinyint(1) NOT NULL DEFAULT '0',
  `is_new` tinyint(1) NOT NULL DEFAULT '0',
  `is_on_sale` tinyint(1) NOT NULL DEFAULT '0',
  `model_3d_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ai_tags` json DEFAULT NULL,
  `seo_title` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `seo_description` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `rating_average` decimal(3,2) NOT NULL DEFAULT '0.00',
  `review_count` int NOT NULL DEFAULT '0',
  `view_count` bigint NOT NULL DEFAULT '0',
  `purchase_count` bigint NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`product_id`),
  UNIQUE KEY `uq_product_slug` (`product_slug`),
  KEY `idx_product_category` (`category_id`),
  KEY `idx_product_brand` (`brand_id`),
  KEY `idx_product_status` (`status`),
  KEY `idx_product_featured` (`is_featured`),
  KEY `idx_product_new` (`is_new`),
  KEY `idx_product_sale` (`is_on_sale`),
  KEY `idx_product_created` (`created_at`),
  CONSTRAINT `fk_product_brand` FOREIGN KEY (`brand_id`) REFERENCES `brands` (`brand_id`) ON DELETE SET NULL,
  CONSTRAINT `fk_product_category` FOREIGN KEY (`category_id`) REFERENCES `categories` (`category_id`) ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=200 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `products`
--

LOCK TABLES `products` WRITE;
/*!40000 ALTER TABLE `products` DISABLE KEYS */;
INSERT INTO `products` VALUES (1,1,1,'Adidas Adizero Adios Pro 4','adidas-adizero-adios-pro-4','ADP4','Giày chạy bộ hiệu năng cao dành cho các buổi chạy tốc độ và thi đấu.','Adidas Adizero Adios Pro 4 là mẫu giày chạy bộ hiệu năng cao trong hệ sinh thái ZoSan. Thiết kế tập trung vào trọng lượng nhẹ, độ hoàn trả năng lượng và khả năng chuyển tiếp mượt mà. Sản phẩm phù hợp cho chạy tempo, interval, race day và các cự ly đường trường.',4990000.00,5490000.00,3250000.00,'VND','active',1,1,1,'/uploads/products/adidas-adizero-adios-pro-4/model.glb','[\"running\", \"race-day\", \"carbon\", \"lightweight\", \"adidas\", \"road-running\"]','Adidas Adizero Adios Pro 4 chính hãng | ZoSan','Adidas Adizero Adios Pro 4 - giày chạy bộ hiệu năng cao, thiết kế nhẹ và hoàn trả năng lượng tốt.',4.80,126,5820,214,'2026-09-03 05:22:58','2026-09-03 05:22:58',NULL),(2,1,1,'Adidas Ultraboost 5','adidas-ultraboost-5','UB5','Giày chạy bộ hàng ngày với đệm êm và thiết kế hiện đại.','Adidas Ultraboost 5 hướng đến nhu cầu chạy bộ hàng ngày, đi bộ và tập luyện nhẹ. Thiết kế ưu tiên sự thoải mái, độ êm và khả năng sử dụng linh hoạt.',4290000.00,4790000.00,2800000.00,'VND','active',1,1,1,NULL,'[\"running\", \"daily-running\", \"comfort\", \"boost\", \"adidas\"]','Adidas Ultraboost 5 chính hãng | ZoSan','Adidas Ultraboost 5 - giày chạy bộ hàng ngày với thiết kế êm ái và hiện đại.',4.70,98,4210,163,'2026-09-03 05:22:58','2026-09-03 05:22:58',NULL),(3,1,2,'Nike Pegasus 41','nike-pegasus-41','PEG41','Giày chạy bộ đa dụng cho luyện tập hàng ngày.','Nike Pegasus 41 là lựa chọn phù hợp cho người chạy muốn một đôi giày linh hoạt để luyện tập thường xuyên. Thiết kế cân bằng giữa độ êm, độ ổn định và phản hồi khi chạy.',3290000.00,3690000.00,2100000.00,'VND','active',0,1,1,NULL,'[\"running\", \"daily-running\", \"nike\", \"training\", \"road\"]','Nike Pegasus 41 chính hãng | ZoSan','Nike Pegasus 41 - giày chạy bộ đa dụng cho luyện tập hàng ngày.',4.60,84,3690,142,'2026-09-03 05:22:58','2026-09-03 05:22:58',NULL),(4,3,3,'Yonex Astrox 100 ZZ','yonex-astrox-100-zz','YON-AX100ZZ','Vợt cầu lông thiên công dành cho người chơi nâng cao.','Yonex Astrox 100 ZZ là mẫu vợt hướng đến người chơi có kỹ thuật tốt, yêu thích lối đánh tấn công và cần khả năng xử lý cầu nhanh.',5190000.00,5790000.00,3500000.00,'VND','active',1,0,1,NULL,'[\"badminton\", \"racket\", \"attack\", \"yonex\", \"advanced\"]','Yonex Astrox 100 ZZ chính hãng | ZoSan','Yonex Astrox 100 ZZ - vợt cầu lông thiên công dành cho người chơi nâng cao.',4.90,152,6380,245,'2026-09-03 05:22:58','2026-09-03 05:22:58',NULL),(5,3,3,'Yonex Nanoflare 1000 Z','yonex-nanoflare-1000-z','YON-NF1000Z','Vợt cầu lông thiên tốc độ, phản tạt nhanh và linh hoạt.','Yonex Nanoflare 1000 Z được thiết kế cho người chơi yêu thích tốc độ vung vợt và khả năng phản tạt. Phù hợp với đánh đôi và lối chơi nhanh.',4990000.00,5490000.00,3300000.00,'VND','active',1,0,0,NULL,'[\"badminton\", \"racket\", \"speed\", \"yonex\", \"doubles\"]','Yonex Nanoflare 1000 Z chính hãng | ZoSan','Yonex Nanoflare 1000 Z - vợt cầu lông thiên tốc độ và phản tạt.',4.80,119,4970,188,'2026-09-03 05:22:58','2026-09-03 05:22:58',NULL),(6,3,4,'Victor Thruster Ryuga II Pro','victor-thruster-ryuga-ii-pro','VIC-RYUGA2','Vợt cầu lông thiên công với cảm giác đầm tay.','Victor Thruster Ryuga II Pro là mẫu vợt thiên công dành cho người chơi nâng cao. Sản phẩm phù hợp với người cần lực đập và cảm giác chắc chắn khi xử lý cầu.',4590000.00,5190000.00,3000000.00,'VND','active',0,0,1,NULL,'[\"badminton\", \"racket\", \"power\", \"victor\", \"attack\"]','Victor Thruster Ryuga II Pro chính hãng | ZoSan','Victor Thruster Ryuga II Pro - vợt cầu lông thiên công, chắc tay.',4.70,76,3150,121,'2026-09-03 05:22:58','2026-09-03 05:22:58',NULL),(7,4,3,'Yonex Power Cushion 65 Z3','yonex-power-cushion-65-z3','YON-65Z3','Giày cầu lông hỗ trợ ổn định và bám sân.','Yonex Power Cushion 65 Z3 là giày cầu lông dành cho người chơi cần độ ổn định trong các pha di chuyển ngang và đổi hướng nhanh.',2890000.00,3290000.00,1850000.00,'VND','active',1,1,1,NULL,'[\"badminton\", \"shoes\", \"court\", \"yonex\", \"stability\"]','Yonex Power Cushion 65 Z3 chính hãng | ZoSan','Yonex Power Cushion 65 Z3 - giày cầu lông hỗ trợ ổn định và bám sân.',4.80,91,4030,157,'2026-09-03 05:22:58','2026-09-03 05:22:58',NULL),(8,4,4,'Victor A970 Nitro Lite','victor-a970-nitro-lite','VIC-A970','Giày cầu lông nhẹ, linh hoạt cho di chuyển tốc độ cao.','Victor A970 Nitro Lite tập trung vào cảm giác nhẹ chân và linh hoạt. Sản phẩm phù hợp cho người chơi phong trào và bán chuyên.',2390000.00,2790000.00,1500000.00,'VND','active',0,1,1,NULL,'[\"badminton\", \"shoes\", \"lightweight\", \"victor\", \"speed\"]','Victor A970 Nitro Lite chính hãng | ZoSan','Victor A970 Nitro Lite - giày cầu lông nhẹ và linh hoạt.',4.60,54,2780,103,'2026-09-03 05:22:58','2026-09-03 05:22:58',NULL),(9,5,3,'Yonex Power Cushion Socks','yonex-power-cushion-socks','YON-PCS','Tất thể thao hỗ trợ vận động và chơi cầu lông.','Tất thể thao Yonex phù hợp cho cầu lông, chạy bộ và tập luyện hàng ngày. Thiết kế ưu tiên sự thoải mái và khả năng sử dụng lâu dài.',189000.00,229000.00,95000.00,'VND','active',0,1,1,NULL,'[\"badminton\", \"accessories\", \"socks\", \"yonex\", \"training\"]','Yonex Power Cushion Socks | ZoSan','Tất thể thao Yonex Power Cushion dành cho cầu lông và luyện tập.',4.50,31,1680,87,'2026-09-03 05:22:58','2026-09-03 05:22:58',NULL),(10,3,5,'Li-Ning Axforce 100','li-ning-axforce-100','LN-AX100','Vợt cầu lông thiên công dành cho người chơi nâng cao.','Li-Ning Axforce 100 hướng đến lối đánh mạnh, phù hợp với người chơi có kỹ thuật tốt và ưu tiên khả năng tấn công.',4290000.00,4790000.00,2750000.00,'VND','active',0,0,1,NULL,'[\"badminton\", \"racket\", \"attack\", \"li-ning\", \"advanced\"]','Li-Ning Axforce 100 chính hãng | ZoSan','Li-Ning Axforce 100 - vợt cầu lông thiên công cho người chơi nâng cao.',4.70,68,2940,112,'2026-09-03 05:22:58','2026-09-03 05:22:58',NULL),(150,3,107,'Vợt cầu lông VNB V88 xanh chính hãng','vot-cau-long-vnb-v88-xanh-chinh-hang','','','Pro V88 Xanh nổi trội là phiên bản mới vừa được ra VNB cho ra mắt vào tháng 7 năm 2022 hướng đến người chơi yêu thích lối đánh tấn công.',638000.00,765600.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(151,3,107,'Vợt cầu lông VNB V88 cam chính hãng','vot-cau-long-vnb-v88-cam-chinh-hang','','','V88 là bản nâng cấp từ V200, nhắm đến là người chơi cầu lông có kinh nghiệm trên 1 năm, người chơi phổ thông, chơi để rèn luyện và duy trì sức khỏe. Đảm bảo chất lượng tốt, ngoại hình ấn tượng, hợp lí về giá cả, V88 đã đáp ứng khá đầy đủ nhu cầu của người chơi về một cây vợt giá rẻ dành cho người chơi có kinh nghiệm, cho người theo lối chơi thiên công thích đập cầu ấp đảo hay người muốn tập nhiều hơn về lực cổ tay.',638000.00,765600.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(152,3,107,'Vợt cầu lông VNB Carbon Training 150g chính hãng','vot-cau-long-vnb-carbon-training-150g-chinh-hang','','','Với VNB Carbon Training 150g, độ nặng đầu của vợt giúp cổ tay người chơi có độ gập phù hợp, lực tay người chơi được dồn về cổ tay nhiều hơn. Từ đó, cánh tay người chơi được tập cả về sức bền cơ lần lực cổ tay mà không phải dùng nhiều sức căng cơ không cần thiết. Như vậy, hiệu quả tập luyện được cao hơn, nâng cao cả sức bền lẫn lực tay cho người chơi.',698000.00,837600.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(153,3,4,'Vợt Cầu Lông Victor DriveX 12 O Zheng Siwei','vot-cau-long-victor-drivex-12-o-zheng-siwei','','','Vợt Cầu Lông Victor DriveX 12 O Zheng Siwei là siêu phẩm công thủ toàn diện được thiết kế riêng cho tay vợt hàng đầu thế giới Zheng Siwei (ZSW) sở hữu thiết kế ấn tượng với gam màu cam chủ đạo.',3590000.00,4200000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(154,3,107,'Vợt cầu lông VNB TC88B chính hãng','vot-cau-long-vnb-tc88b-chinh-hang','','','Không ngừng tìm tòi và phát triển, thương hiệu VNB Sports đến từ Việt Nam vừa cho ra mắt Vợt cầu lông VNB TC88B hướng đến lối chơi toàn diện, công ngon thủ tốt.',799000.00,958800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(155,3,107,'Vợt cầu lông VNB TC88C chính hãng','vot-cau-long-vnb-tc88c-chinh-hang','','','Vợt cầu lông VNB TC88C chính hãng có trọng lượng 3U nổi trội cho lối chơi toàn diện, công ngon thủ tốt và yêu cầu trình độ Trung Bình+ trở lên mới kham nổi đấy nhé!',799000.00,958800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(156,3,107,'Vợt cầu lông VNB V200i Hồng chính hãng','vot-cau-long-vnb-v200i-hong-chinh-hang','','','Vợt cầu lông VNB V200i Hồng với thiết kế khá nữ tính kết hợp cùng tông màu nổi bật hứa hẹn sẽ làm các bạn nữ lông thủ chết mê ngay từ cái nhìn đầu tiên đi cùng đó với thông số 75g cùng độ nặng đầu 300mm thích hợp dành cho những người mới tập chơi.',529000.00,634800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(157,3,107,'Vợt cầu lông VNB V200 Đỏ chính hãng','vot-cau-long-vnb-v200-do-chinh-hang','','','Đối với bất kì ai khi mới bắt đầu tham gia chơi cầu lông dù là nâng cao sức khỏe, chơi vì đam mê hay mong muốn theo đuổi con đường thi đấu cầu lông chuyên nghiệp đều cần cho mình một cây vợt phù hợp. Nhưng không phải ai ngay từ đầu cũng định hướng được lối đánh của mình. Tất cả đều phải trải qua khoảng thời gian tìm hiểu, luyện tập thường xuyên để từ từ biết được mình hợp với lối đánh nào, dòng vợt nào. VNB tự hào mang đến cho bạn một cây vợt được thiết kế từ chính những kinh nghiệm đúc kết và trải nghiệm thực tế để cho ra vợt cầu lông VNB V200.',529000.00,634800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(158,3,107,'Vợt cầu lông VNB V200 Xanh chính hãng','vot-cau-long-vnb-v200-xanh-chinh-hang','','','Cũng như vợt cầu lông VNB V200 Đỏ, đối tượng mà V200 Xanh nhắm đến là người mới bắt đầu chơi cầu lông, người chơi phổ thông, chơi để rèn luyện và duy trì sức khỏe. Đảm bảo chất lượng tốt, ngoại hình ấn tượng, hợp lí về giá cả, V200 Xanh đã đáp ứng khá đầy đủ nhu cầu của người chơi về một cây vợt dành cho người mới bắt đầu, cho người theo lối chơi thiên công thích đập cầu ấp đảo hay người muốn tập nhiều hơn về lực cổ tay.',529000.00,634800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(159,3,108,'Cặp vợt cầu lông Kumpoo trẻ em Poping Candy chính hãng','cap-vot-cau-long-kumpoo-tre-em-poping-candy-chinh-hang','','','Cặp vợt cầu lông Kumpoo trẻ em Popping Candy chính hãng là lựa chọn được thiết kế dành riêng cho các bé đang trong giai đoạn làm quen với bộ môn cầu lông. Sở hữu kích thước gọn nhẹ cùng chiều dài chỉ 580 mm.',850000.00,1020000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(160,3,109,'Vợt cầu lông Felet Arcana','vot-cau-long-felet-arcana','','','Vợt cầu lông Felet Arcana là mẫu vợt hướng đến sự cân bằng giữa tốc độ xử lý và khả năng kiểm soát, phù hợp với người chơi đang tìm kiếm một cây vợt có cảm giác đánh ổn định và dễ làm quen.',1190000.00,1428000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(161,3,4,'Vợt cầu lông Victor Auraspeed 3200','vot-cau-long-victor-auraspeed-3200','','','Vợt cầu lông Victor Auraspeed 3200 thuộc dòng Auraspeed của Victor, được định hướng cho lối chơi tốc độ với khả năng vung vợt nhanh và phản hồi cầu nhạy. Sản phẩm sử dụng cấu tạo Graphite + Resin cho cả khung và đũa vợt, kết hợp cùng thiết kế cân bằng để tạo cảm giác linh hoạt trong quá trình xử lý cầu.',1250000.00,1800000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(162,3,110,'Vợt cầu lông Taro Warrior\'s Force VTR01-2601 chính hãng','vot-cau-long-taro-warrior-s-force-vtr01-2601-chinh-hang','','','Vợt cầu lông Taro Warrior\'s Force VTR01-2601 lấy cảm hứng từ hình ảnh những chiến binh mạnh mẽ, thể hiện tinh thần quyết đoán và chủ động trên sân cầu. Mẫu vợt nổi bật với tông màu đen bạc kết hợp các đường nét đồ họa sắc sảo trên khung và thân vợt, tạo nên diện mạo thể thao, cá tính và mạnh mẽ.',580000.00,696000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(163,3,110,'Vợt cầu lông Taro Blaze Hunter VTR01-2602 chính hãng','vot-cau-long-taro-blaze-hunter-vtr01-2602-chinh-hang','','','Vợt cầu lông Taro Blaze Hunter VTR01-2602 hướng đến người chơi phong trào và trình độ trung cấp đang tìm kiếm một mẫu vợt có thiên hướng tấn công nhưng không quá nặng tay.',580000.00,696000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(164,3,110,'Vợt cầu lông Taro Aura Zenith VTR01-2608 chính hãng','vot-cau-long-taro-aura-zenith-vtr01-2608-chinh-hang','','','Vợt cầu lông Taro Aura Zenith VTR01-2608 gây ấn tượng với diện mạo hiện đại, các đường nét được hoàn thiện gọn gàng và mang phong cách thể thao. Mẫu vợt sử dụng Carbon Fiber, trọng lượng 4U cùng điểm cân bằng 295 ± 2 mm, tạo cảm giác cầm tương đối cân đối và dễ thao tác.',580000.00,696000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(165,3,4,'Vợt cầu lông Victor Auraspeed 100X TD','vot-cau-long-victor-auraspeed-100x-td','','','Vợt cầu lông Victor Auraspeed 100X TD là mẫu vợt thuộc dòng Auraspeed, nổi bật với định hướng tốc độ, phản tạt và khả năng xử lý cầu linh hoạt. Sản phẩm mang thiết kế lấy cảm hứng từ phong cách Takedown (TD), thể hiện tinh thần mạnh mẽ, dứt khoát và chủ động gây áp lực trong những pha cầu tốc độ cao.',2990000.00,3588000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(166,3,109,'Vợt cầu lông Felet Tai-G Comfort chính hãng','vot-cau-long-felet-tai-g-comfort-chinh-hang','','','Vợt cầu lông Felet Tai-G Comfort là mẫu vợt được phát triển theo hướng dễ chơi, linh hoạt và tạo cảm giác thoải mái hơn trong quá trình thi đấu.',2550000.00,3060000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(167,3,109,'Vợt cầu lông Felet Neo 722','vot-cau-long-felet-neo-722','','','Vợt cầu lông Felet Neo 722 là mẫu vợt cầu lông được phát triển theo hướng cân bằng giữa độ linh hoạt, cảm giác cầu và hiệu suất thi đấu, phù hợp với nhu cầu sử dụng đa dạng của người chơi phong trào.',699000.00,838800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(168,3,109,'Vợt cầu lông Felet Lavender Bloom chính hãng','vot-cau-long-felet-lavender-bloom-chinh-hang','','','Lấy cảm hứng từ sắc tím đặc trưng của hoa lavender, vợt cầu lông Felet Lavender Bloom mang đến diện mạo nhẹ nhàng và có phần thanh lịch hơn so với những mẫu vợt thể thao thiên về màu sắc mạnh.',699000.00,838800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(169,3,109,'Vợt cầu lông Felet Jade Bloom chính hãng','vot-cau-long-felet-jade-bloom-chinh-hang','','','Mang sắc trắng kết hợp xanh jade, vợt cầu lông Felet Jade Bloom tạo ấn tượng với diện mạo trẻ trung nhưng không quá cầu kỳ. Cách phối màu nhẹ nhàng giúp cây vợt có vẻ ngoài thanh thoát, phù hợp với người chơi yêu thích phong cách thể thao hiện đại và muốn tạo điểm nhấn riêng trên sân.',699000.00,838800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(170,3,109,'Vợt cầu lông Felet Crystal Bloom chính hãng','vot-cau-long-felet-crystal-bloom-chinh-hang','','','Vợt cầu lông Felet Crystal Bloom sở hữu diện mạo trẻ trung với sắc trắng làm tông màu chủ đạo, kết hợp cùng các chi tiết xanh dương và đen để tạo điểm nhấn trên thân và khung vợt.',699000.00,838800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(171,3,109,'Vợt cầu lông Felet Cherry Bloom chính hãng','vot-cau-long-felet-cherry-bloom-chinh-hang','','','Vợt cầu lông Felet Cherry Bloom thuộc dòng Moderate của Felet, hướng đến người chơi trình độ cơ bản đến trung bình đang muốn cải thiện kỹ thuật và khả năng kiểm soát cầu.',699000.00,838800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(172,3,111,'Vợt cầu lông Hundred Nitrix 80 Bullet chính hãng','vot-cau-long-hundred-nitrix-80-bullet-chinh-hang','','','Vợt cầu lông Hundred Nitrix 80 Bullet là mẫu vợt được thương hiệu Hundred ra mắt vào tháng 8/2026, hướng đến người chơi theo đuổi lối đánh tấn công tốc độ cao. Cây vợt sở hữu diện mạo nổi bật với tông xanh chủ đạo, tạo cảm giác mạnh mẽ, hiện đại và phù hợp với tinh thần tốc độ mà dòng Nitrix 80 Bullet hướng đến.',3799000.00,4558800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(173,3,108,'Vợt cầu lông Kumpoo QF-13','vot-cau-long-kumpoo-qf-13','','','Vợt cầu lông Kumpoo QF-13 thuộc dòng QF Series của Kumpoo, được phát triển theo định hướng dễ sử dụng, linh hoạt và phù hợp với người đang xây dựng nền tảng kỹ thuật.',739000.00,886800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(174,3,108,'Vợt cầu lông Kumpoo QF-12','vot-cau-long-kumpoo-qf-12','','','Vợt cầu lông Kumpoo QF-12 mang phong cách thiết kế lấy cảm hứng từ ba hình tượng sóng, gió và lửa, gợi nên tinh thần chuyển động mềm mại nhưng vẫn đầy sức mạnh trong từng pha cầu.',690000.00,828000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(175,3,108,'Vợt cầu lông Kumpoo Ride The Wind S - Xám chính hãng','vot-cau-long-kumpoo-ride-the-wind-s-xam-chinh-hang','','','Vợt cầu lông Kumpoo Ride The Wind S - Xám mang đến diện mạo hiện đại với gam xám làm chủ đạo, tạo cảm giác gọn gàng và có phần mạnh mẽ ngay từ cái nhìn đầu tiên.',1500000.00,1800000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(176,3,108,'Vợt cầu lông Kumpoo AK7 II chính hãng','vot-cau-long-kumpoo-ak7-ii-chinh-hang','','','Vợt cầu lông Kumpoo AK7 II là mẫu vợt thiên công dành cho những người chơi thích cảm giác làm chủ nhịp cầu và tạo sức ép bằng những pha xử lý dứt khoát.',790000.00,948000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(177,3,108,'Vợt cầu lông Kumpoo Pines II','vot-cau-long-kumpoo-pines-ii','','','Vợt cầu lông Kumpoo Pines II là mẫu vợt được xây dựng theo phong cách thiên công, hướng đến những pha xử lý chủ động và khả năng duy trì sức ép trong trận đấu.',950000.00,1140000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(178,3,108,'Vợt cầu lông Kumpoo Dream','vot-cau-long-kumpoo-dream','','','Vợt cầu lông Kumpoo Dream mang đến diện mạo trẻ trung với hai phiên bản trắng và hồng pastel, lấy cảm hứng từ hình ảnh hoa trà trắng cùng những cánh bướm bạc.',938000.00,1125600.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(179,3,108,'Vợt cầu lông Kumpoo QF-10','vot-cau-long-kumpoo-qf-10','','','Vợt cầu lông Kumpoo QF-10 mang đến diện mạo trẻ trung nhưng vẫn giữ được nét thanh lịch nhờ cách phối màu tinh tế và cảm hứng thiết kế hiện đại.',739000.00,886800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(180,3,108,'Vợt cầu lông Kumpoo Lorie 10','vot-cau-long-kumpoo-lorie-10','','','Vợt cầu lông Kumpoo Lorie 10 mang đến một nét chấm phá đầy nữ tính trong bộ sưu tập của Kumpoo khi lấy cảm hứng từ váy Lolita và những chiếc nơ ren, kết hợp cùng gam màu pastel ngọt ngào.',670000.00,804000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(181,3,108,'Vợt cầu lông Kumpoo Shuriken Pro','vot-cau-long-kumpoo-shuriken-pro','','','Vợt cầu lông Kumpoo Shuriken Pro lấy cảm hứng từ hình ảnh phi tiêu Shuriken của Nhật Bản, nổi bật với diện mạo mạnh mẽ, cá tính và đậm chất chiến đấu.',690000.00,828000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(182,3,108,'Vợt cầu lông Kumpoo Kunai Pro chính hãng','vot-cau-long-kumpoo-kunai-pro-chinh-hang','','','Vợt cầu lông Kumpoo Kunai Pro đến từ thương hiệu Kumpoo, gây ấn tượng với thiết kế đen cam cực chiến, tái hiện hình ảnh mang hơi thở của những chiến binh mạnh mẽ, đầy tinh thần tấn công.',690000.00,828000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(183,3,108,'Vợt cầu lông Kumpoo Blue Dome chính hãng','vot-cau-long-kumpoo-blue-dome-chinh-hang','','','Vợt cầu lông Kumpoo Blue Dome gây ấn tượng với phối màu trắng và tím nhạt, tạo diện mạo hiện đại, nhẹ nhàng nhưng vẫn giữ được tinh thần thể thao.',859000.00,1030800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(184,3,108,'Vợt cầu lông Kumpoo White Dew chính hãng','vot-cau-long-kumpoo-white-dew-chinh-hang','','','Vợt cầu lông Kumpoo White Dew sở hữu vẻ ngoài thanh lịch với sự kết hợp giữa hai gam trắng và hồng, tạo cảm giác nhẹ nhàng nhưng vẫn giữ được nét trẻ trung, năng động.',859000.00,1030800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(185,3,108,'Vợt cầu lông Kumpoo Peach Blossom chính hãng','vot-cau-long-kumpoo-peach-blossom-chinh-hang','','','Vợt cầu lông Kumpoo Peach Blossom nổi bật với thiết kế trắng/hồng lấy cảm hứng từ hoa đào, tạo cảm giác trẻ trung và thanh lịch khi sử dụng trên sân.',859000.00,1030800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(186,3,108,'Vợt cầu lông Kumpoo Wintersweet chính hãng','vot-cau-long-kumpoo-wintersweet-chinh-hang','','','Vợt cầu lông Kumpoo Wintersweet gây chú ý bởi sự kết hợp giữa cấu hình thiên về công thủ toàn diện và thiết kế mang cảm hứng Á Đông. Sắc đen – trắng chủ đạo cùng họa tiết nghệ thuật lấy cảm hứng từ hoa mai mùa đông tạo cho cây vợt diện mạo trầm, thanh lịch và khác biệt so với những mẫu vợt thể thao sử dụng màu sắc nổi bật.',899000.00,1078800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(187,3,108,'Vợt cầu lông Kumpoo B.DUCK Cute','vot-cau-long-kumpoo-b-duck-cute','','','Vợt cầu lông Kumpoo B.DUCK Cute là phiên bản hợp tác giữa Kumpoo và B.Duck, hướng đến người chơi phong trào yêu thích sự kết hợp giữa hiệu năng thi đấu và phong cách cá nhân.',849000.00,1018800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(188,3,108,'Vợt cầu lông Kumpoo MC77 - Xanh lá chính hãng','vot-cau-long-kumpoo-mc77-xanh-la-chinh-hang','','','Vợt cầu lông Kumpoo MC77 - Xanh lá thuộc dòng MC-Series của Kumpoo, hướng đến người mới bắt đầu và người chơi phong trào cần một cây vợt dễ làm quen, ổn định và có khả năng đáp ứng nhiều tình huống trên sân.',729000.00,874800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(189,3,108,'Vợt cầu lông Kumpoo KZ-10','vot-cau-long-kumpoo-kz-10','','','Vợt cầu lông Kumpoo KZ-10 hướng đến lối chơi công thủ toàn diện, dành cho người chơi phong trào muốn một cây vợt có thể theo sát nhịp độ trận đấu và xử lý linh hoạt ở nhiều tình huống.',890000.00,1068000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(190,3,108,'Vợt cầu lông Kumpoo Flower Dance Pro chính hãng','vot-cau-long-kumpoo-flower-dance-pro-chinh-hang','','','Vợt cầu lông Kumpoo Flower Dance Pro là mẫu vợt hướng đến người chơi yêu thích cảm giác nhẹ tay, linh hoạt và dễ xử lý. Cây vợt gây ấn tượng với phong cách thiết kế nữ tính khi kết hợp tone hồng – trắng, họa tiết hoa pastel và lớp sơn nhám, tạo diện mạo thanh lịch nhưng vẫn nổi bật trên sân.',690000.00,828000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(191,3,4,'Vợt Cầu Lông Victor Thruster Ryuga II Pro CO26 | Victor China Open 2026','vot-cau-long-victor-thruster-ryuga-ii-pro-co26-victor-china-open-2026','','','Vợt Cầu Lông Victor Thruster Ryuga II Pro CO26 | Victor China Open 2026 là phiên bản đặc biệt được VICTOR ra mắt nhân dịp China Open 2026, mang trong mình dấu ấn của một trong những giải đấu cầu lông danh giá nhất thế giới.',4350000.00,5220000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(192,3,111,'Vợt cầu lông Hundred Nano Neo 7000','vot-cau-long-hundred-nano-neo-7000','','','Vợt cầu lông Hundred Nano Neo 7000 sở hữu thiết kế thể thao mạnh mẽ với những đường nét góc cạnh, mang đến vẻ ngoài hiện đại và đầy năng lượng.',1340000.00,1608000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(193,3,111,'Vợt cầu lông Hundred Predator 84 Extreme - Xanh lục/xám đậm chính hãng','vot-cau-long-hundred-predator-84-extreme-xanh-luc-xam-dam-chinh-hang','','','Vợt cầu lông Hundred Predator 84 Extreme - Xanh lục/xám đậm là lựa chọn dành cho những người chơi muốn gia tăng sức mạnh trong từng pha tấn công.',1290000.00,1548000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(194,3,111,'Vợt cầu lông Hundred Nitrix 10','vot-cau-long-hundred-nitrix-10','','','Vợt cầu lông Hundred Nitrix 10 là mẫu vợt thuộc dòng Nitrix của Hundred, được phát triển dành cho người chơi theo đuổi lối đánh tấn công mạnh mẽ nhưng vẫn mong muốn một cây vợt dễ làm quen và khai thác sức mạnh hiệu quả.',789000.00,946800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(195,3,112,'Vợt cầu lông Apacs Pro Commander 6.4 New chính hãng','vot-cau-long-apacs-pro-commander-6-4-new-chinh-hang','','','Vợt cầu lông Apacs Pro Commander 6.4 New là mẫu vợt được định hướng cho lối chơi tấn công, nổi bật với thiết kế mạnh mẽ cùng cấu trúc khung và thân vợt sử dụng vật liệu carbon.',1879000.00,2254800.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(196,3,113,'Vợt cầu lông Forza Precision TI-X1 chính hãng','vot-cau-long-forza-precision-ti-x1-chinh-hang','','','Vợt cầu lông Forza Precision TI-X1 sở hữu cấu hình thân dẻo (Flexible) và trọng tâm nhẹ đầu (Head Light), phù hợp với người chơi ưu tiên khả năng xử lý nhanh và sự linh hoạt trong các pha cầu.',1450000.00,1740000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(197,3,113,'Vợt cầu lông Forza Precision 72F chính hãng','vot-cau-long-forza-precision-72f-chinh-hang','','','Vợt cầu lông Forza Precision 72F là mẫu vợt thuộc dòng Precision của FZ FORZA, được phát triển với trọng tâm là tốc độ xử lý, khả năng điều khiển và độ chính xác trong từng pha cầu.',1500000.00,1800000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(198,3,113,'Vợt cầu lông Forza HT Power 30-V2 chính hãng','vot-cau-long-forza-ht-power-30-v2-chinh-hang','','','Vợt cầu lông Forza HT Power 30-V2 là mẫu vợt thuộc dòng HT Power của FZ FORZA, hướng đến người chơi mới bắt đầu và lông thủ trình độ trung cấp đang tìm kiếm một cây vợt có khả năng hỗ trợ tốt cho lối chơi công thủ toàn diện.',1500000.00,1800000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL),(199,3,113,'Vợt cầu lông Forza Precision TI-X5 chính hãng','vot-cau-long-forza-precision-ti-x5-chinh-hang','','','Vợt cầu lông Forza Precision TI-X5 sở hữu phối màu hồng nhạt kết hợp cùng các chi tiết màu đen hiện đại, tạo nên diện mạo trẻ trung nhưng vẫn giữ được nét mạnh mẽ của một cây vợt thể thao.',1900000.00,2280000.00,NULL,'VND','active',0,0,0,NULL,NULL,NULL,NULL,0.00,0,0,0,'2026-09-24 15:36:44','2026-09-24 15:36:44',NULL);
/*!40000 ALTER TABLE `products` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `return_items`
--

DROP TABLE IF EXISTS `return_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `return_items` (
  `return_item_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `return_request_id` bigint unsigned NOT NULL,
  `order_item_id` bigint unsigned NOT NULL,
  `quantity` int NOT NULL DEFAULT '1',
  `reason` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`return_item_id`),
  KEY `idx_return_item_request` (`return_request_id`),
  KEY `idx_return_item_order_item` (`order_item_id`),
  CONSTRAINT `fk_return_item_order_item` FOREIGN KEY (`order_item_id`) REFERENCES `order_items` (`order_item_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_return_item_request` FOREIGN KEY (`return_request_id`) REFERENCES `return_requests` (`return_request_id`) ON DELETE CASCADE,
  CONSTRAINT `chk_return_quantity` CHECK ((`quantity` > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `return_items`
--

LOCK TABLES `return_items` WRITE;
/*!40000 ALTER TABLE `return_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `return_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `return_requests`
--

DROP TABLE IF EXISTS `return_requests`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `return_requests` (
  `return_request_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `order_id` bigint unsigned NOT NULL,
  `user_id` int unsigned NOT NULL,
  `request_type` enum('return','exchange','refund') COLLATE utf8mb4_unicode_ci NOT NULL,
  `reason_code` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reason_description` text COLLATE utf8mb4_unicode_ci,
  `status` enum('pending','approved','rejected','shipping_back','received','processing','completed','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `refund_amount` decimal(12,2) NOT NULL DEFAULT '0.00',
  `requested_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `processed_at` datetime DEFAULT NULL,
  `processed_by` int unsigned DEFAULT NULL,
  `admin_note` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`return_request_id`),
  KEY `idx_return_order` (`order_id`),
  KEY `idx_return_user` (`user_id`),
  KEY `idx_return_status` (`status`),
  KEY `fk_return_processed_by` (`processed_by`),
  CONSTRAINT `fk_return_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`order_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_return_processed_by` FOREIGN KEY (`processed_by`) REFERENCES `users` (`user_id`) ON DELETE SET NULL,
  CONSTRAINT `fk_return_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `return_requests`
--

LOCK TABLES `return_requests` WRITE;
/*!40000 ALTER TABLE `return_requests` DISABLE KEYS */;
/*!40000 ALTER TABLE `return_requests` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `session_schedules`
--

DROP TABLE IF EXISTS `session_schedules`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `session_schedules` (
  `session_id` int unsigned NOT NULL AUTO_INCREMENT,
  `enrollment_id` int unsigned NOT NULL,
  `booking_id` int unsigned NOT NULL,
  `attendance_status` enum('scheduled','attended','absent','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'scheduled',
  `coach_notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`session_id`),
  KEY `idx_session_enrollment` (`enrollment_id`),
  KEY `idx_session_booking` (`booking_id`),
  KEY `idx_session_attendance` (`attendance_status`),
  CONSTRAINT `fk_session_booking` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`booking_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_session_enrollment` FOREIGN KEY (`enrollment_id`) REFERENCES `course_enrollments` (`enrollment_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `session_schedules`
--

LOCK TABLES `session_schedules` WRITE;
/*!40000 ALTER TABLE `session_schedules` DISABLE KEYS */;
/*!40000 ALTER TABLE `session_schedules` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `shipment_tracking_events`
--

DROP TABLE IF EXISTS `shipment_tracking_events`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `shipment_tracking_events` (
  `tracking_event_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `shipment_id` bigint unsigned NOT NULL,
  `status` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `location` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `event_time` datetime NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`tracking_event_id`),
  KEY `idx_tracking_shipment` (`shipment_id`),
  KEY `idx_tracking_event_time` (`event_time`),
  CONSTRAINT `fk_tracking_shipment` FOREIGN KEY (`shipment_id`) REFERENCES `shipments` (`shipment_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `shipment_tracking_events`
--

LOCK TABLES `shipment_tracking_events` WRITE;
/*!40000 ALTER TABLE `shipment_tracking_events` DISABLE KEYS */;
/*!40000 ALTER TABLE `shipment_tracking_events` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `shipments`
--

DROP TABLE IF EXISTS `shipments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `shipments` (
  `shipment_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `order_id` bigint unsigned NOT NULL,
  `shipping_method_id` int unsigned NOT NULL,
  `tracking_number` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `carrier_name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `shipping_fee` decimal(12,2) NOT NULL DEFAULT '0.00',
  `status` enum('pending','picked_up','in_transit','out_for_delivery','delivered','failed','returned') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `shipped_at` datetime DEFAULT NULL,
  `delivered_at` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`shipment_id`),
  UNIQUE KEY `uq_tracking_number` (`tracking_number`),
  KEY `idx_shipment_order` (`order_id`),
  KEY `idx_shipment_method` (`shipping_method_id`),
  KEY `idx_shipment_status` (`status`),
  CONSTRAINT `fk_shipment_method` FOREIGN KEY (`shipping_method_id`) REFERENCES `shipping_methods` (`shipping_method_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_shipment_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`order_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `shipments`
--

LOCK TABLES `shipments` WRITE;
/*!40000 ALTER TABLE `shipments` DISABLE KEYS */;
/*!40000 ALTER TABLE `shipments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `shipping_methods`
--

DROP TABLE IF EXISTS `shipping_methods`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `shipping_methods` (
  `shipping_method_id` int unsigned NOT NULL AUTO_INCREMENT,
  `method_code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `method_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `provider_name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `base_fee` decimal(12,2) NOT NULL DEFAULT '0.00',
  `estimated_days_min` int DEFAULT NULL,
  `estimated_days_max` int DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`shipping_method_id`),
  UNIQUE KEY `uq_shipping_method_code` (`method_code`),
  KEY `idx_shipping_active` (`is_active`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `shipping_methods`
--

LOCK TABLES `shipping_methods` WRITE;
/*!40000 ALTER TABLE `shipping_methods` DISABLE KEYS */;
INSERT INTO `shipping_methods` VALUES (1,'STANDARD','Giao hàng tiêu chuẩn','Giao hàng tiêu chuẩn toàn quốc.',NULL,25000.00,2,5,1,'2026-09-02 08:07:40','2026-09-02 08:07:40'),(2,'EXPRESS','Giao hàng nhanh','Giao hàng nhanh cho các khu vực hỗ trợ.',NULL,40000.00,1,3,1,'2026-09-02 08:07:40','2026-09-02 08:07:40');
/*!40000 ALTER TABLE `shipping_methods` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_activity_logs`
--

DROP TABLE IF EXISTS `user_activity_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_activity_logs` (
  `activity_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int unsigned NOT NULL,
  `activity_type` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entity_type` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `entity_id` bigint unsigned DEFAULT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `metadata` json DEFAULT NULL,
  `ip_address` varchar(45) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `user_agent` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`activity_id`),
  KEY `idx_activity_user` (`user_id`),
  KEY `idx_activity_type` (`activity_type`),
  KEY `idx_activity_entity` (`entity_type`,`entity_id`),
  KEY `idx_activity_created` (`created_at`),
  CONSTRAINT `fk_activity_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=20 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_activity_logs`
--

LOCK TABLES `user_activity_logs` WRITE;
/*!40000 ALTER TABLE `user_activity_logs` DISABLE KEYS */;
INSERT INTO `user_activity_logs` VALUES (1,1,'settings_updated',NULL,NULL,'Người dùng cập nhật cài đặt tài khoản.','{\"keys\": [\"theme\"]}','172.20.0.5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36','2026-09-02 08:28:42'),(2,1,'settings_updated',NULL,NULL,'Người dùng cập nhật cài đặt tài khoản.','{\"keys\": [\"theme\"]}','172.20.0.5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36','2026-09-03 09:58:02'),(3,1,'settings_updated',NULL,NULL,'Người dùng cập nhật cài đặt tài khoản.','{\"keys\": [\"theme\"]}','172.20.0.5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36','2026-09-03 09:58:03'),(4,1,'settings_updated',NULL,NULL,'Người dùng cập nhật cài đặt tài khoản.','{\"keys\": [\"theme\"]}','172.20.0.5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36','2026-09-03 10:04:23'),(5,1,'settings_updated',NULL,NULL,'Người dùng cập nhật cài đặt tài khoản.','{\"keys\": [\"theme\"]}','172.20.0.5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36','2026-09-03 10:23:41'),(6,1,'settings_updated',NULL,NULL,'Người dùng cập nhật cài đặt tài khoản.','{\"keys\": [\"theme\"]}','172.20.0.5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36','2026-09-03 13:02:02'),(7,1,'settings_updated',NULL,NULL,'Người dùng cập nhật cài đặt tài khoản.','{\"keys\": [\"theme\"]}','172.20.0.5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36','2026-09-03 13:02:31'),(8,1,'settings_updated',NULL,NULL,'Người dùng cập nhật cài đặt tài khoản.','{\"keys\": [\"theme\"]}','172.20.0.5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36','2026-09-03 13:07:18'),(9,1,'settings_updated',NULL,NULL,'Người dùng cập nhật cài đặt tài khoản.','{\"keys\": [\"theme\"]}','172.20.0.5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36','2026-09-03 13:14:50'),(10,1,'settings_updated',NULL,NULL,'Người dùng cập nhật cài đặt tài khoản.','{\"keys\": [\"theme\"]}','172.20.0.5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36','2026-09-03 13:14:51'),(11,1,'settings_updated',NULL,NULL,'Người dùng cập nhật cài đặt tài khoản.','{\"keys\": [\"theme\"]}','172.20.0.5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36','2026-09-07 16:20:12'),(12,1,'settings_updated',NULL,NULL,'Người dùng cập nhật cài đặt tài khoản.','{\"keys\": [\"theme\"]}','172.20.0.5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36','2026-09-07 16:20:14'),(13,1,'settings_updated',NULL,NULL,'Người dùng cập nhật cài đặt tài khoản.','{\"keys\": [\"theme\"]}','172.20.0.5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36','2026-09-16 11:38:32'),(14,1,'settings_updated',NULL,NULL,'Người dùng cập nhật cài đặt tài khoản.','{\"keys\": [\"theme\"]}','172.20.0.5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36','2026-09-22 02:56:36'),(15,1,'settings_updated',NULL,NULL,'Người dùng cập nhật cài đặt tài khoản.','{\"keys\": [\"theme\"]}','172.20.0.5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36','2026-09-25 03:39:50'),(16,1,'settings_updated',NULL,NULL,'Người dùng cập nhật cài đặt tài khoản.','{\"keys\": [\"theme\"]}','172.20.0.5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36','2026-09-25 03:39:51'),(17,1,'settings_updated',NULL,NULL,'Người dùng cập nhật cài đặt tài khoản.','{\"keys\": [\"theme\"]}','172.20.0.5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36','2026-09-29 06:45:55'),(18,1,'settings_updated',NULL,NULL,'Người dùng cập nhật cài đặt tài khoản.','{\"keys\": [\"theme\"]}','172.20.0.5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36','2026-09-29 06:46:04'),(19,1,'settings_updated',NULL,NULL,'Người dùng cập nhật cài đặt tài khoản.','{\"keys\": [\"theme\"]}','172.20.0.5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36','2026-09-29 06:47:29');
/*!40000 ALTER TABLE `user_activity_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_addresses`
--

DROP TABLE IF EXISTS `user_addresses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_addresses` (
  `address_id` int unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int unsigned NOT NULL,
  `recipient_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `phone_number` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `address_line` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ward` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `district` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `province` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `postal_code` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `country` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Vietnam',
  `address_label` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_default` tinyint(1) NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`address_id`),
  KEY `idx_addresses_user` (`user_id`),
  KEY `idx_addresses_default` (`user_id`,`is_default`),
  CONSTRAINT `fk_addresses_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_addresses`
--

LOCK TABLES `user_addresses` WRITE;
/*!40000 ALTER TABLE `user_addresses` DISABLE KEYS */;
/*!40000 ALTER TABLE `user_addresses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_data_requests`
--

DROP TABLE IF EXISTS `user_data_requests`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_data_requests` (
  `request_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int unsigned NOT NULL,
  `request_type` enum('export','delete_history','delete_account') COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('pending','processing','completed','failed','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `request_payload` json DEFAULT NULL,
  `result_path` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `error_message` text COLLATE utf8mb4_unicode_ci,
  `requested_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `processed_at` timestamp NULL DEFAULT NULL,
  `expires_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`request_id`),
  KEY `idx_data_request_user` (`user_id`),
  KEY `idx_data_request_type` (`request_type`),
  KEY `idx_data_request_status` (`status`),
  KEY `idx_data_request_time` (`requested_at`),
  CONSTRAINT `fk_data_request_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_data_requests`
--

LOCK TABLES `user_data_requests` WRITE;
/*!40000 ALTER TABLE `user_data_requests` DISABLE KEYS */;
/*!40000 ALTER TABLE `user_data_requests` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_sessions`
--

DROP TABLE IF EXISTS `user_sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_sessions` (
  `session_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int unsigned NOT NULL,
  `session_token_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `device_name` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `browser_name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `operating_system` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `device_type` enum('desktop','mobile','tablet','unknown') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'unknown',
  `ip_address` varchar(45) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `user_agent` text COLLATE utf8mb4_unicode_ci,
  `last_activity_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `expires_at` datetime DEFAULT NULL,
  `revoked_at` datetime DEFAULT NULL,
  PRIMARY KEY (`session_id`),
  UNIQUE KEY `uq_session_token` (`session_token_hash`),
  KEY `idx_sessions_user` (`user_id`),
  KEY `idx_sessions_activity` (`last_activity_at`),
  KEY `idx_sessions_revoked` (`revoked_at`),
  KEY `idx_sessions_expiry` (`expires_at`),
  CONSTRAINT `fk_sessions_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_sessions`
--

LOCK TABLES `user_sessions` WRITE;
/*!40000 ALTER TABLE `user_sessions` DISABLE KEYS */;
/*!40000 ALTER TABLE `user_sessions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_settings`
--

DROP TABLE IF EXISTS `user_settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_settings` (
  `setting_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int unsigned NOT NULL,
  `setting_key` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `setting_value` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`setting_id`),
  UNIQUE KEY `uq_user_setting` (`user_id`,`setting_key`),
  KEY `idx_user_settings_user` (`user_id`),
  KEY `idx_user_settings_key` (`setting_key`),
  CONSTRAINT `fk_user_settings_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=20 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_settings`
--

LOCK TABLES `user_settings` WRITE;
/*!40000 ALTER TABLE `user_settings` DISABLE KEYS */;
INSERT INTO `user_settings` VALUES (1,1,'theme','dark','2026-09-02 08:28:42','2026-09-29 06:47:29');
/*!40000 ALTER TABLE `user_settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `user_id` int unsigned NOT NULL AUTO_INCREMENT,
  `first_name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `last_name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `phone_number` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `avatar_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `password_hash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `account_activation_hash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `account_activated_at` datetime DEFAULT NULL,
  `google_id` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `auth_provider` enum('local','google') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'local',
  `role` enum('member','admin','staff','coach') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'member',
  `is_banned` tinyint(1) NOT NULL DEFAULT '0',
  `banned_at` datetime DEFAULT NULL,
  `banned_reason` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reset_token_hash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reset_token_expires_at` datetime DEFAULT NULL,
  `loyalty_coin` int NOT NULL DEFAULT '0',
  `membership_tier` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Bronze',
  `last_login_at` datetime DEFAULT NULL,
  `last_login_ip` varchar(45) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `session_version` int unsigned NOT NULL DEFAULT '1',
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uq_users_email` (`email`),
  UNIQUE KEY `uq_users_phone` (`phone_number`),
  UNIQUE KEY `uq_users_google_id` (`google_id`),
  KEY `idx_users_role` (`role`),
  KEY `idx_users_banned` (`is_banned`),
  KEY `idx_users_auth_provider` (`auth_provider`),
  KEY `idx_users_created` (`created_at`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (1,'Đinh','Hoàng','24520529@gm.uit.edu.vn',NULL,'/api/profile/avatar-file?file=avatar_1_f0bc5abb827cc9e5895e899f.jpg','$2y$10$wg6uAN2UlKeI5Lf8jWiNs.7XvCpRUVqQ/iOeBeWchn5Kdeyu.V4nS',NULL,NULL,NULL,'local','member',0,NULL,NULL,NULL,NULL,0,'Bronze',NULL,NULL,'2026-09-02 08:19:10','2026-09-02 08:20:55',1),(6,'Đinh','Hoàng','hle9971@gmail.com',NULL,'https://lh3.googleusercontent.com/a/ACg8ocK7xpVCu2Y-5hfwXnoA31ZCH3j9AxwyIbGHjZfMjFYVwTrDRgiUaA=s96-c','$2y$10$Wz8p6m/bGtWbiTHS8/JqEOWxFGmj8eLZH0u0aqlwVJdikVvVj64Kq',NULL,NULL,'106700926085632173456','google','member',0,NULL,NULL,NULL,NULL,0,'Bronze',NULL,NULL,'2026-09-29 05:31:58','2026-10-04 06:44:38',1),(7,'Đinh','Hoàng','tranlehoaithuong1982006@gmail.com',NULL,NULL,'$2y$10$gf4X9.3n3ZHsxZyaf9JphuzWPm1luKS444OzLN.P0gZ/l/e2xLxDC','ee1ad7655516cac68381184234b848d6f6d1ba6ded9281c5e0dd6bdf42f648e0',NULL,NULL,'local','member',0,NULL,NULL,NULL,NULL,0,'Bronze',NULL,NULL,'2026-10-04 06:46:52','2026-10-04 06:46:52',1);
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `variant_inventories`
--

DROP TABLE IF EXISTS `variant_inventories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `variant_inventories` (
  `inventory_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `variant_id` int unsigned NOT NULL,
  `location_id` int unsigned NOT NULL,
  `quantity` int NOT NULL DEFAULT '0',
  `reserved_quantity` int NOT NULL DEFAULT '0',
  `low_stock_threshold` int NOT NULL DEFAULT '5',
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`inventory_id`),
  UNIQUE KEY `uq_variant_location` (`variant_id`,`location_id`),
  KEY `idx_inventory_variant` (`variant_id`),
  KEY `idx_inventory_location` (`location_id`),
  CONSTRAINT `fk_inventory_location` FOREIGN KEY (`location_id`) REFERENCES `inventory_locations` (`location_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_inventory_variant` FOREIGN KEY (`variant_id`) REFERENCES `product_variants` (`variant_id`) ON DELETE CASCADE,
  CONSTRAINT `chk_inventory_quantity` CHECK ((`quantity` >= 0))
) ENGINE=InnoDB AUTO_INCREMENT=537 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `variant_inventories`
--

LOCK TABLES `variant_inventories` WRITE;
/*!40000 ALTER TABLE `variant_inventories` DISABLE KEYS */;
INSERT INTO `variant_inventories` VALUES (1,1,1,100,0,5,'2026-10-05 07:36:34'),(2,1,2,27,0,5,'2026-10-05 07:36:34'),(3,2,1,78,0,5,'2026-10-05 07:36:34'),(4,2,2,47,0,5,'2026-10-05 07:36:34'),(5,3,1,37,0,5,'2026-10-05 07:36:34'),(6,3,2,16,0,5,'2026-10-05 07:36:34'),(7,4,1,59,0,5,'2026-10-05 07:36:34'),(8,4,2,60,0,5,'2026-10-05 07:36:34'),(9,5,1,40,0,5,'2026-10-05 07:36:34'),(10,6,1,28,0,5,'2026-10-05 07:36:34'),(11,6,2,99,0,5,'2026-10-05 07:36:34'),(12,7,1,106,0,5,'2026-10-05 07:36:34'),(13,7,2,33,0,5,'2026-10-05 07:36:34'),(14,8,1,53,0,5,'2026-10-05 07:36:34'),(15,8,2,38,0,5,'2026-10-05 07:36:34'),(16,9,1,101,0,5,'2026-10-05 07:36:34'),(17,10,1,76,0,5,'2026-10-05 07:36:34'),(18,10,2,85,0,5,'2026-10-05 07:36:34'),(19,11,1,19,0,5,'2026-10-05 07:36:34'),(20,11,2,90,0,5,'2026-10-05 07:36:34'),(21,12,1,86,0,5,'2026-10-05 07:36:34'),(22,12,2,83,0,5,'2026-10-05 07:36:34'),(23,13,1,43,0,5,'2026-10-05 07:36:34'),(24,14,1,42,0,3,'2026-10-05 07:36:34'),(25,14,2,14,0,3,'2026-10-05 07:36:34'),(26,15,1,74,0,3,'2026-10-05 07:36:34'),(27,15,2,31,0,3,'2026-10-05 07:36:34'),(28,16,1,97,0,3,'2026-10-05 07:36:34'),(29,17,1,89,0,3,'2026-10-05 07:36:34'),(30,17,2,92,0,3,'2026-10-05 07:36:34'),(31,18,1,15,0,3,'2026-10-05 07:36:34'),(32,18,2,57,0,3,'2026-10-05 07:36:34'),(33,19,1,22,0,3,'2026-10-05 07:36:34'),(34,20,1,50,0,3,'2026-10-05 07:36:34'),(35,20,2,77,0,3,'2026-10-05 07:36:34'),(36,21,1,58,0,3,'2026-10-05 07:36:34'),(37,21,2,95,0,3,'2026-10-05 07:36:34'),(38,22,1,102,0,3,'2026-10-05 07:36:34'),(39,23,1,73,0,5,'2026-10-05 07:36:34'),(40,23,2,56,0,5,'2026-10-05 07:36:34'),(41,24,1,94,0,5,'2026-10-05 07:36:34'),(42,24,2,54,0,5,'2026-10-05 07:36:34'),(43,25,1,72,0,5,'2026-10-05 07:36:34'),(44,25,2,88,0,5,'2026-10-05 07:36:34'),(45,26,1,30,0,5,'2026-10-05 07:36:34'),(46,27,1,35,0,5,'2026-10-05 07:36:34'),(47,27,2,67,0,5,'2026-10-05 07:36:34'),(48,28,1,80,0,5,'2026-10-05 07:36:34'),(49,28,2,44,0,5,'2026-10-05 07:36:34'),(50,29,1,64,0,5,'2026-10-05 07:36:34'),(51,29,2,11,0,5,'2026-10-05 07:36:34'),(52,30,1,66,0,5,'2026-10-05 07:36:34'),(53,31,1,13,0,5,'2026-10-05 07:36:34'),(54,31,2,25,0,5,'2026-10-05 07:36:34'),(55,32,1,82,0,5,'2026-10-05 07:36:34'),(56,32,2,87,0,5,'2026-10-05 07:36:34'),(57,33,1,34,0,5,'2026-10-05 07:36:34'),(58,33,2,24,0,5,'2026-10-05 07:36:34'),(59,34,1,12,0,5,'2026-10-05 07:36:34'),(60,35,1,65,0,3,'2026-10-05 07:36:34'),(61,35,2,75,0,3,'2026-10-05 07:36:34'),(62,36,1,49,0,3,'2026-10-05 07:36:34'),(63,36,2,48,0,3,'2026-10-05 07:36:34'),(64,37,1,41,0,3,'2026-10-05 07:36:34'),(500,100,20,103,0,5,'2026-10-05 07:36:34'),(501,101,20,91,0,5,'2026-10-05 07:36:34'),(502,102,20,110,0,5,'2026-10-05 07:36:34'),(503,103,20,84,0,5,'2026-10-05 07:36:34'),(504,104,20,61,0,5,'2026-10-05 07:36:34'),(505,105,20,17,0,5,'2026-10-05 07:36:34'),(506,106,20,21,0,5,'2026-10-05 07:36:34'),(507,107,20,45,0,5,'2026-10-05 07:36:34'),(508,108,20,32,0,5,'2026-10-05 07:36:34'),(509,109,20,111,0,5,'2026-10-05 07:36:34'),(510,110,20,63,0,5,'2026-10-05 07:36:34'),(511,111,20,36,0,5,'2026-10-05 07:36:34'),(512,112,20,96,0,5,'2026-10-05 07:36:34'),(513,113,20,68,0,5,'2026-10-05 07:36:34'),(514,114,20,105,0,5,'2026-10-05 07:36:34'),(515,115,20,46,0,5,'2026-10-05 07:36:34'),(516,116,20,81,0,5,'2026-10-05 07:36:34'),(517,117,20,39,0,5,'2026-10-05 07:36:34'),(518,118,20,55,0,5,'2026-10-05 07:36:34'),(519,119,20,20,0,5,'2026-10-05 07:36:34'),(520,120,20,51,0,5,'2026-10-05 07:36:34'),(521,121,20,71,0,5,'2026-10-05 07:36:34'),(522,122,20,69,0,5,'2026-10-05 07:36:34'),(523,123,20,109,0,5,'2026-10-05 07:36:34'),(524,124,20,62,0,5,'2026-10-05 07:36:34'),(525,125,20,29,0,5,'2026-10-05 07:36:34'),(526,126,20,70,0,5,'2026-10-05 07:36:34'),(527,127,20,23,0,5,'2026-10-05 07:36:34'),(528,128,20,108,0,5,'2026-10-05 07:36:34'),(529,129,20,78,0,5,'2026-10-10 18:50:02'),(530,130,20,25,0,5,'2026-10-05 09:44:00'),(531,131,20,98,0,5,'2026-10-05 07:36:34'),(532,132,20,104,0,5,'2026-10-05 07:36:34'),(533,133,20,18,0,5,'2026-10-05 07:36:34'),(534,131,1,51,0,5,'2026-10-05 09:45:48'),(535,132,1,102,0,5,'2026-10-10 19:07:24'),(536,133,1,92,0,5,'2026-10-05 09:45:48');
/*!40000 ALTER TABLE `variant_inventories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `wishlist_items`
--

DROP TABLE IF EXISTS `wishlist_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `wishlist_items` (
  `wishlist_item_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `wishlist_id` bigint unsigned NOT NULL,
  `product_id` int unsigned NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`wishlist_item_id`),
  UNIQUE KEY `uq_wishlist_product` (`wishlist_id`,`product_id`),
  KEY `idx_wishlist_product` (`product_id`),
  CONSTRAINT `fk_wishlist_item_list` FOREIGN KEY (`wishlist_id`) REFERENCES `wishlists` (`wishlist_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_wishlist_item_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`product_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `wishlist_items`
--

LOCK TABLES `wishlist_items` WRITE;
/*!40000 ALTER TABLE `wishlist_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `wishlist_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `wishlists`
--

DROP TABLE IF EXISTS `wishlists`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `wishlists` (
  `wishlist_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int unsigned NOT NULL,
  `wishlist_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Yêu thích',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`wishlist_id`),
  UNIQUE KEY `uq_user_wishlist` (`user_id`,`wishlist_name`),
  CONSTRAINT `fk_wishlist_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `wishlists`
--

LOCK TABLES `wishlists` WRITE;
/*!40000 ALTER TABLE `wishlists` DISABLE KEYS */;
/*!40000 ALTER TABLE `wishlists` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-10-11 11:43:56
