import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import React from 'react';
import { fileURLToPath } from 'node:url';
import { renderToString } from 'react-dom/server';
import { createServer } from 'vite';

let language = 'vi';
let theme = 'light';
globalThis.localStorage = { getItem: key => key === 'zosan_language' ? language : theme };
const server = await createServer({ root: fileURLToPath(new URL('../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom' });
try {
  const require = createRequire(new URL('../package.json', import.meta.url));
  const { MemoryRouter } = require('react-router-dom');
  const { ThemeProvider } = await server.ssrLoadModule('/src/context/ThemeContext.jsx');
  const { default: AdminLayout } = await server.ssrLoadModule('/src/layout/AdminLayout.jsx');
  const { default: AdminSelect } = await server.ssrLoadModule('/src/layout/AdminSelect.jsx');
  for (const [name, vi, en] of [
    ['DashboardAdmin', 'Đang tải thông tin tổng quan SportHub', 'Loading the SportHub overview'],
    ['Products', 'Quản lý sản phẩm', 'Product management'],
    ['Orders', 'Quản lý đơn hàng', 'Order management'],
    ['Coupons', 'Quản lý mã giảm giá', 'Coupon management'],
    ['BookingPayments', 'Thanh toán đặt sân', 'Court booking payments'],
    ['CommunityPosts', 'Quản lý bài viết cộng đồng', 'Community post management'],
    ['Customers', 'Quản lý khách hàng', 'Customer management'],
    ['Courts', 'Quản lý sân thể thao', 'Court management'],
    ['Bookings', 'Quản lý đơn đặt sân', 'Booking management'],
  ]) {
    const { default: Page } = await server.ssrLoadModule(`/src/pages/admin/${name}.jsx`);
    for (theme of ['light', 'dark']) {
      for (language of ['vi', 'en', 'vi']) {
        const html = renderToString(React.createElement(MemoryRouter, null, React.createElement(ThemeProvider, null, React.createElement(AdminLayout, null, React.createElement(Page)))));
        assert(html.includes(language === 'vi' ? vi : en), `${name} ${language}: missing localized title`);
        assert(html.includes(`data-sh-theme="${theme}"`), `${name}: wrong theme`);
        assert(html.includes(language === 'en' ? 'Admin navigation' : 'Điều hướng quản trị'), `${name}: sidebar not localized`);
        assert(!html.includes('[object Object]'), `${name} ${language}: invalid message interpolation`);
        console.log(`${name} ${theme}/${language}: render OK`);
      }
    }
  }
  for (language of ['vi', 'en', 'vi']) {
    const html = renderToString(React.createElement(ThemeProvider, null, React.createElement(AdminSelect, { value: 'active', required: true, name: 'status', 'aria-label': 'Trạng thái' }, React.createElement('option', { value: 'active' }, 'Đang hoạt động'))));
    assert(html.includes('role="combobox"'));
    assert(html.includes(language === 'en' ? 'Active' : 'Đang hoạt động'));
    assert(html.includes('required=""'));
    assert(html.includes('name="status"'));
  }
  console.log('AdminSelect bilingual/form SSR: OK');
} finally {
  await server.close();
}
