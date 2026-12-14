FROM php:8.2-apache

# Make Composer available before installing the API dependencies.
COPY --from=composer:latest /usr/bin/composer /usr/bin/composer

# Cập nhật hệ điều hành ảo, cài unzip và các extension cần thiết cho PHP
RUN apt-get update && apt-get install -y \
    libzip-dev \
    libpng-dev \
    libjpeg62-turbo-dev \
    libwebp-dev \
    unzip && \
    docker-php-ext-configure gd --with-jpeg --with-webp && \
    docker-php-ext-install zip pdo pdo_mysql gd && \
    rm -rf /var/lib/apt/lists/*

# Cấu hình PHP bảo mật, múi giờ Việt Nam và giới hạn upload
RUN printf "expose_php = Off\ndate.timezone = Asia/Ho_Chi_Minh\nupload_max_filesize = 10M\npost_max_size = 12M\nsession.cookie_httponly = 1\nsession.cookie_samesite = Lax\nsession.use_strict_mode = 1\n" > /usr/local/etc/php/conf.d/zosan-security.ini

# Kích hoạt module rewrite cho Apache
RUN a2enmod rewrite

# Cập nhật DocumentRoot
ENV APACHE_DOCUMENT_ROOT /var/www/html/public
RUN sed -ri -e 's!/var/www/html!${APACHE_DOCUMENT_ROOT}!g' /etc/apache2/sites-available/*.conf
RUN sed -ri -e 's!/var/www/!${APACHE_DOCUMENT_ROOT}!g' /etc/apache2/apache2.conf /etc/apache2/conf-available/*.conf

# Đặt thư mục làm việc và sao chép mã nguồn PHP vào image
WORKDIR /var/www/html
COPY . /var/www/html

# Cài đặt các phụ thuộc PHP bằng Composer (nếu có composer.json/composer.lock).
# Fail the image build instead of silently starting without the autoloader.
RUN if [ -f composer.json ]; then composer install --no-dev --optimize-autoloader --no-interaction; fi && \
    if [ -f community-deps/composer.json ]; then composer install --working-dir=community-deps --no-dev --optimize-autoloader --no-interaction; fi

# Đảm bảo quyền cho Apache
RUN chown -R www-data:www-data /var/www/html

