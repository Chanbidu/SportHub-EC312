FROM php:8.2-apache

# Make Composer available before installing the API dependencies.
COPY --from=composer:latest /usr/bin/composer /usr/bin/composer

# Cập nhật hệ điều hành ảo, cài unzip và các extension cần thiết cho PHP
RUN apt-get update && apt-get install -y \
    libzip-dev \
    unzip && \
    docker-php-ext-install zip pdo pdo_mysql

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
RUN if [ -f composer.json ]; then composer install --no-dev --optimize-autoloader --no-interaction; fi

# Đảm bảo quyền cho Apache
RUN chown -R www-data:www-data /var/www/html

