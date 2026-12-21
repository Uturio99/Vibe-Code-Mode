# VCM Native Optimized + Crew 0.2.0 — kế hoạch triển khai

**Quyết định 21/12/2026:** Dừng hướng Native Batch; giữ mẫu thử để tham khảo. Chọn thay đổi nhỏ nhất: cải thiện chỉ dẫn VCM về cách dùng tool Native, giữ Crew độc lập. Đây là kế hoạch cho phiên tiếp theo (22/12/2026), chưa triển khai. Không tự chạy theo lịch. Không dùng plan cũ làm lệnh bật lại Batch.

**Đích v1:** hai gói cài riêng: VCM `1.1.0` dự kiến trên DSH `0.3.0-rc.4` và đúng Crew `0.2.0` đã rà soát. Kiểm cùng một lead Native local `spawn`, ba lần bàn giao serial. Người dùng vẫn làm được việc nhỏ trực tiếp khi Crew không bật. Không quảng cáo tính năng chạy script hay kiểm soát đọc mới.

**Sau v1:** nghiệm thu Desktop, máy thứ hai và A/B model thật nếu có duyệt riêng về máy, profile, model, dữ liệu, ngân sách, rollback. **Không làm:** Batch, PTC, `run_code`, `workflow`, cache liên phiên, cơ chế filesystem mới, sửa Crew/Router/runtime cài đặt, thay quyền, tự triển khai hoặc công bố. Sandbox ghi không phải biên đọc. Giữ nguyên quyền Native, không mô tả VCM là công cụ cô lập tệp.

## Dữ liệu đã kiểm và rủi ro

- `bundle/` là VCM 1.0.0, SHA-256 patch `98391B2004A1A7505C4CAA738B73A917AAEC1E7CB75CE08C14282C161A17412B`. Snapshot gốc giữ hai row workflow. Bộ tiền kiểm bỏ đúng `workflow-ptc`, `tool-workflow` trong bộ nhớ. T2 phải bỏ chúng trong gói mới theo phê duyệt, không bỏ thêm hàng đang dùng. Kiểm tra bản sao sạch từ Git trước lần đầu.
- Lock fixture `401E0F816F0DAFB02596BD30F0BDC16B7448B154286541EA570E266913E583FF`. Đã có preflight mount + đăng ký hai tool Router, không chứng minh tuyến thực thi hay worker chạy. Router upstream `0.6.0` không đăng ký được schema nullable ở rc.4; fixture chỉ áp dụng bản sửa schema đã kiểm cho bản sao riêng. Xác nhận người dùng đích có Router tương thích. Không tự sửa profile và không coi fake route là đạt.
- Crew SHA-256 tarball `31AA991FC87BAAF113BD6088C8F928E2D9D7E0B093CE5AF03D91439E7187B4F1`, entry `03FF886833D56E5DAB4EDC0B0B3E1623F69A08E6628B38A444F36D57313D5467`. Gói ở thư mục tạm khi bàn giao ban đầu, không nằm trong Git VCM. Lấy đúng artifact từ bản lưu, không suy ra từ tên hay nhánh main. Nếu thiếu hoặc hash khác: chặn cổng ghép gói, không lấy source thay. Hồi quy riêng cũ: unit 43, Native 10, probe 4, Vibe Native-only 3; không cộng vào kết quả tích hợp mới.
- Native Batch bị đóng băng: caller được dùng `read` không chứng minh quyền trên tệp thực; `dsh-fs-sandbox` rc.4 giới hạn ghi. Không mở lại nếu chưa có bằng chứng cơ chế kiểm quyền lúc đọc, nhu cầu từ benchmark và phê duyệt mới. 29 ca kiểm thuần không phải cổng sản phẩm mới.

## Quy tắc điều phối

Orchestrator sở hữu quyết định, tiền kiểm, hash, chạy lại và ký báo cáo. Rookie làm dữ liệu và đo đạc; Worker xử lý persona, tích hợp Native; reviewer độc lập đánh giá Spec và Quality. Mỗi việc một người ghi, reviewer không phải tác giả. Trước khi giao: công bố khả năng tính phí, kiểm sức chứa, dùng đúng một kind hoặc role qua Router, đối chiếu chính xác provider/model được phép, chỉ truyền effort nếu có giá trị. Không tự thay model, không gọi lại khi chưa rõ đã spawn. Không dùng Crew để tự nghiệm thu chính nó. Không giao cấp con. Giao brief ngắn gồm mục tiêu, phạm vi, tiêu chí, lần thử, bằng chứng. Sau hai lần thất bại cùng giả thuyết, giữ log và ngừng cách đó.

Mỗi task lưu báo cáo trong `docs/verification/` đã loại dữ liệu cá nhân: đầu vào, diff, lệnh, exit, số ca, loại trừ, kết luận, rủi ro. Trước khi tạo các đường dẫn mới, mở allowlist `.gitignore` đúng tệp cho `test/`, `docs/verification/` và hướng dẫn; kiểm `git status` và `git diff --cached`. Không đưa log thô, thư mục runtime, fixture sinh tự động, tài khoản, secret hoặc gói cài vào Git. Không sửa `node_modules`. Sau mỗi bước có review, chỉ chuyển khi điểm chặn đã được xử lý.

## T0 — Orchestrator: cố định baseline

- [ ] Tạo nhánh làm việc riêng từ commit bàn giao, ghi SHA. Kiểm 6 tệp bundle, hai hash Crew, manifest và lock. Giữ bản sao sản phẩm gốc để rollback, không lưu tarball trong thư mục tạm duy nhất. Không sửa checkout Crew cũ dù đang có thay đổi chưa commit.
- [ ] Chạy lệnh tiền kiểm trong README bằng Node 26.13.1, npm 11.20.0; dùng fixture có sẵn. Nếu phải tái tạo chỉ dùng lock đã ghim, `npm ci --ignore-scripts` trong fixture riêng theo phê duyệt. Xác nhận hai marker, không PTC, adapter giả duy nhất. Không dùng probe lịch sử. Thất bại phân loại `unavailable`, không coi là lỗi chức năng.
- [ ] Đóng gói bản gốc để đối chiếu với `npm.cmd pack --ignore-scripts` trong `bundle/` vào thư mục mới ngoài cây phát hành. Baseline hành vi chỉ chạy với hai row workflow đã loại như preflight. Ghi rõ khác biệt so với bản gốc. Không dùng baseline đã lọc để khẳng định preset cũ nguyên vẹn đã chạy.

## T1 — Rookie: bộ so sánh không thiên lệch

- [ ] Tạo `test/cases.mjs`, `test/metrics.mjs`, `test/metrics.test.mjs` bằng `node:test` và stdlib. Tái dùng dữ liệu tổng hợp của `spike/hybrid/cases.mjs` nếu phù hợp; không import tool Batch. Đáp án tĩnh được viết độc lập, có mã ca, file, số dòng, nội dung, lý do từ chối, điều kiện dừng.
- [ ] Ca bắt buộc: biết sẵn dòng cần đọc, tìm literal nhiều tệp, đoạn trùng, không tìm thấy trong cửa sổ, Unicode/CRLF, tệp thay đổi giữa hai lượt, yêu cầu quyền bị từ chối, tác vụ nhỏ không giao, bàn giao nhiều lượt. Không dùng dữ liệu thật.
- [ ] Đo số call ngoài/nội bộ, lần đọc trùng cùng phiên bản, số lần dispatch con, byte UTF-8 kết quả và tổng request adapter (kể cả persona/schema, lịch sử, đọc bù và lead/worker). Chỉ lưu tổng hợp. Test cố ý sai một dòng, thiếu bước hoặc bỏ request con phải thất bại. Chạy `node --test test/metrics.test.mjs` và review riêng.

## T2 — Worker: nâng VCM bằng thay đổi tối thiểu

- [ ] Thêm `test/preset.test.mjs` kiểm cấu trúc trước khi sửa; dùng trình phân tích YAML có sẵn từ fixture, không thêm dependency. Test phải đỏ đúng vì phiên bản/row/chỉ dẫn chưa đổi, không vì thiếu môi trường.
- [ ] Chỉ sửa `bundle/cordis.patch.yml`, `bundle/package.json`, `bundle/docs/DETAIL.md`, hai locale khi nội dung cần đổi. Giữ tên package, `vibe-code`, engine, icon, chỉ dẫn an toàn và hợp đồng giao việc. Bỏ đúng hai row workflow và isolate `workflowEngine` nếu không còn dùng. Không đưa Crew vào preset, không đổi Standard, không thêm tool mới.
- [ ] Persona ngắn: biết chính xác vị trí thì đọc thẳng; chưa biết thì tìm có giới hạn trước, đọc cửa sổ liên quan và mở rộng khi thiếu. Chỉ tái dùng kết quả còn hiệu lực, đọc lại khi có thay đổi hoặc nghi ngờ. Không biến quy tắc tối ưu thành lệnh bỏ qua kiểm chứng; không thử đường khác khi deny. Không tự đổi ngưỡng compaction/pruning nếu chưa có số liệu.
- [ ] Việc nhỏ làm trực tiếp. Khi cần chuyên môn/bối cảnh riêng, kiểm công cụ và tuyến thật. Crew là opt-in, không tự bật serial. Phân biệt legacy và serial, không gọi Native khác để vượt `held`. Brief dùng tham chiếu thay cho lịch sử; report riêng trước proof; lead kiểm nội dung. Đảm bảo lời nhắc không đòi tool đã bỏ.
- [ ] Chạy `node --test test/preset.test.mjs`, so cấu trúc với baseline, review cả hướng dẫn hiển thị. Pack `1.1.0` vào thư mục mới. Kiểm danh sách tệp, SHA-256, manifest, patch và entry; không còn thao tác xóa row trong bộ nạp ứng viên.

## T3 — Worker khác: kiểm hai artifact cùng phiên

- [ ] Tạo `test/paired-native.mjs`, dùng `VCM_PACKED_DIR` và `CREW_PACKED_DIR` bắt buộc, kiểm `realpath` và hash trước nạp. Tách phần dựng host có thể dùng chung từ `vcm-crew/fixture/preflight.mjs`, giữ kiểm baseline riêng. Nạp nguyên patch VCM ứng viên và Crew từ tarball giải nén, không fallback source. Dùng Router thật với bản sửa tương thích đã nêu, state riêng, fake adapter, Native spawn thật, không HTTP listener. Không sửa profile hiện tại.
- [ ] Chạy `node --test --test-isolation=none test/paired-native.mjs`. Kiểm `composedPreset`, persona đã render, danh sách tool ở chính request gửi adapter, không `workflow`, `run_code`, `vibe_batch`. Dùng Native tìm và đọc dữ liệu trong ca tổng hợp, kiểm đáp án rồi sử dụng kết quả trong brief. Không chỉ gọi `ctx.tools.execute` rồi suy ra model đã thấy nội dung.
- [ ] Ba chế độ: Crew tắt (việc nhỏ không spawn), Host bật legacy (giữ receipt và giới hạn cũ), Host bật `enabled:true, serial:true` (chuỗi chính). Thử route bị từ chối trước: không worker request, spawn, report hay proof. Sau đó một lead duy nhất chạy `implement`, `review`, `implement` bằng ba lượt riêng. Đối chiếu danh mục, provider/model, effort, parent, child, run, UUID `attemptId`, revision và sự kiện theo ID. Không dùng thời gian làm bằng chứng.
- [ ] Worker ghi report bằng Native write rồi proof một dòng riêng. Lead chờ đúng `completed`, kiểm nội dung report thực và `crew_check({attemptId})` phải `matched` cùng lượt trước khi chuyển. Ca âm tách phiên: report deny phải có 0 ghi proof/ghi thay/spawn tiếp; report sai dù proof matched thì lead dừng; proof nhiều dòng mismatch; stale ID không đọc; hủy, unload, dispatch chưa rõ không retry. Tách ràng buộc do Crew thực thi với kỷ luật do fixture/lead thực hiện.
- [ ] Tắt lại Host Crew, xác nhận persona và công cụ Native còn dùng được. Reviewer độc lập kiểm từng log đã rút gọn, nhất là bằng chứng từ cùng phiên và không có mock route. Nếu agent con không có tool dự kiến, báo thiếu điều kiện; không cấp quyền bổ sung âm thầm.

## T4 — Orchestrator và Rookie: đánh giá lợi ích

- [ ] So cùng dữ liệu, quyền, đáp án, model giả và trạng thái Crew ở baseline/ứng viên. Tách phần tăng do persona với phần giảm do chiến lược đọc. Mỗi ca chạy ba lần, giữ mọi lần lỗi, báo trung vị và chênh lệch theo từng ca. Đối chứng Native tối ưu, không cố ép baseline đọc cả repo.
- [ ] Bắt buộc đúng toàn bộ đáp án, không bỏ thông tin cần kiểm, không làm yếu quy tắc quyền/hủy. Với kịch bản tương đương, báo cả tăng/giảm byte và số thao tác. Không kế thừa mục tiêu 30% của Batch làm tuyên bố cho persona. Nếu không thấy lợi ích, ưu tiên rút gọn chỉ dẫn và ghi rõ chưa chứng minh tối ưu; không quảng bá tiết kiệm.
- [ ] Adapter kịch bản chỉ chứng minh khả năng vận hành và dung lượng của kịch bản, không chứng minh LLM tự chọn chiến lược hay giảm chi phí. Muốn đo hành vi thật cần A/B riêng đã duyệt, cùng model/effort/cache, cộng token và phí mọi agent. Không tự gọi model thật để kiểm sản phẩm.

## T5–T6 — Reviewer độc lập và Orchestrator: bàn giao

- [ ] Review toàn diff so với SHA T0 và hồ sơ từng bước. Hai phán quyết độc lập Spec/Quality, không còn lỗi chặn. Lead chạy lại mọi lệnh T1–T4 trên đúng gói cuối; sửa gói thì pack lại, đối chiếu hash và chạy lại. Ghi rõ mức kiểm với Router tương thích, phần không kiểm UI, Desktop, máy khác và provider thật.
- [ ] Chỉ sau khi đạt: hai `.tgz` riêng, `SHA256SUMS`, `QUICKSTART.md`, `VERIFICATION.md`. Hướng dẫn nêu điều kiện DSH, Router tương thích, opt-in legacy/serial, kiểm receipt, cách tắt, khôi phục VCM 1.0.0 và cấu hình cũ sau khi worker dừng. Không đổi Router. Không cài Desktop hay tạo GitHub Release nếu chưa duyệt.
- [ ] Trạng thái cuối phân biệt rõ: gói chạy trong fixture; hành vi model thật chưa đo; triển khai máy đích chưa nghiệm thu. Nếu thiếu điều kiện, báo cổng cụ thể thay vì nhận xong sản phẩm.
