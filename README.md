# VCM — Vibe Code Mode

Kho riêng cho preset DSH và kiểm thử tích hợp với Crew. **Snapshot hiện tại: VCM 1.0.0**, DSH `0.3.0-rc.4`. Chưa có bản Native Optimized 1.1.0. Crew `0.2.0` là gói riêng; không suy ra mã ở nhánh chính của kho Crew là bản ứng viên đã kiểm.

## Bắt đầu phiên tới

Đọc [kế hoạch Native Optimized](docs/superpowers/plans/2026-12-21-vcm-native-optimized.md). Bắt đầu T0, không tiếp tục goal Native Batch cũ. Hướng mới tối ưu cách dùng Native qua persona, không tạo đường đọc tệp mới. Kết quả đã có: kiểm khởi động VCM với hai row workflow bị bỏ trong bộ thử và đăng ký Router tương thích. Chưa xác minh hai gói cuối trong cùng phiên.

- `bundle/`: sáu tệp gốc VCM. Bản gốc **vẫn khai báo workflow và PTC**; không chạy preset nguyên bản trong ca kiểm không PTC. Việc bỏ hai row khỏi sản phẩm thuộc T2.
- `vcm-crew/fixture/`: môi trường thử cô lập; `preflight.mjs` lọc hai row trong bộ nhớ, dùng bản sao Router sửa schema và không mở HTTP. Không dùng phép thử này thay kiểm gói cuối. Mỗi lần chạy tạo thư mục `router-preflight-*` cục bộ.
- `spike/hybrid/`: lưu tham khảo logic Batch và 29 ca kiểm thuần, **không tích hợp hoặc bật**. Bộ thử cũ không chứng minh quyền đọc tệp thực. Không đưa trial, liên kết thư mục, bản ghi phiên hay bản cài vào Git.

## Tái lập tiền kiểm (PowerShell, Node 26.13.1 / npm 11.20.0)

Chỉ cài trong fixture riêng nếu được phép. Lệnh đầu tải phụ thuộc từ registry; nếu đã có môi trường đúng lock thì bỏ qua. Các phép thử dùng adapter giả, không kiểm Desktop.

```powershell
npm.cmd ci --prefix vcm-crew/fixture --ignore-scripts --no-audit --no-fund
$env:NODE_OPTIONS='--preserve-symlinks --preserve-symlinks-main'
$env:VCM_PATCH=(Resolve-Path bundle/cordis.patch.yml).Path
node vcm-crew/fixture/preflight.mjs
node --test --test-isolation=none spike/hybrid/cases.test.mjs spike/hybrid/batch.test.mjs
```

Mong đợi `VCM_PRESET_MOUNT_OK`, `VCM_ROUTER_REGISTRATION_OK`, 29/29. Các kết quả này không chứng minh tiết kiệm token, chạy trên máy khác hoặc Crew serial trong VCM. Chưa phát hành hay triển khai Desktop.
