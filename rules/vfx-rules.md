# Luật làm VFX bằng VFX.LAB

Bộ luật cho AI làm hiệu ứng qua MCP `vfx-lab` và cho người duyệt. Đọc hết trước khi làm hiệu ứng đầu tiên trong phiên. Yêu cầu của chủ dự án mâu thuẫn với luật thì làm theo chủ dự án và nói rõ luật nào bị bỏ qua.

## 0. Chỉ dùng khi được gọi, xong thì tắt

Luật của chủ dự án (2026-11-30): VFX.LAB chỉ dùng khi chủ dự án gọi đến. Một trình soạn chạy ẩn bỏ quên đã giữ 1,5 GiB RAM và ăn nửa nhân CPU suốt gần 3 ngày.

- Chỉ gọi tool của MCP `vfx-lab` khi chủ dự án nhờ làm, sửa hay xuất hiệu ứng, hoặc gọi tên VFX.LAB. Máy chủ chưa chạy thì tool nào cũng tự bật nó và mở trình soạn, kể cả `status` và `get_guide`.
- Xong việc thì tắt máy chủ và trình soạn chạy ẩn mà phiên đã bật, rồi mới báo xong; không để chúng chạy tiếp sau phiên. Máy có lệnh `vfx-lab`: chạy `vfx-lab stop` thành một lệnh riêng, rồi kiểm là không còn tiến trình nào của trình soạn chạy ẩn.
- Chủ dự án còn đang xem hoặc chỉnh trong cửa sổ VFX.LAB thì để máy chủ lại cho cửa sổ đó, chỉ tắt trình soạn chạy ẩn, và ghi trong báo cáo là VFX.LAB còn chạy.

## 1. Quy trình bắt buộc

1. **Chốt đề bài trước khi đặt lớp.** Ghi ra 6 dòng: loại hiệu ứng (đòn chém, trúng đòn, nổ, đạn, hào quang, hồi máu…), một lần hay lặp, góc camera của game, cỡ trên màn hình game (px), bảng màu (mã hex lấy từ ảnh ref), các nhịp thời gian (mục 6). Thiếu thông tin thì hỏi chủ dự án; không có ai để hỏi thì chọn mặc định ở mục 6 và nói ra.
2. **Bắt đầu từ hiệu ứng mẫu gần nhất** (mục 4): `open_effect` mẫu đó, `get_effect`, đổi tên bằng `set_project`, rồi sửa. Chỉ dựng từ `new_effect` khi không mẫu nào gần.
3. **Sửa theo lô:** mỗi `edit` là một ý (ví dụ "lửa nửa phải"). Đọc `warnings` trả về và sửa hết.
4. **Xem sau mỗi lô:** `render` 6 đến 9 khung, nhìn contact sheet. Không báo xong khi chưa nhìn ảnh. Lệnh chạy không lỗi không có nghĩa là hiệu ứng đẹp.
5. **So với ref:** đặt khung đẹp nhất của bản dựng cạnh ref, liệt kê chỗ khác (hình, màu, cỡ, nhịp), sửa tối đa 3 vòng rồi báo chủ dự án kèm danh sách chỗ còn khác.
6. **Lưu** bằng `save_effect` (vào `effects/`), rồi **xuất** bằng `export_godot` (mục 10) khi chủ dự án cần đưa vào game.
7. **Báo cáo:** đường dẫn video hoặc contact sheet, file Godot, chỗ còn khác ref, chỗ chưa kiểm.

## 2. Thế giới, đơn vị, camera

- 1 đơn vị = 1 mét, trục y hướng lên. Ma-nơ-canh (`figure: true`) cao 1,75. Ngực nhân vật ở y≈1,1 đến 1,3.
- Gốc toạ độ (0,0,0) là điểm sinh hiệu ứng trong game: chân nhân vật với hiệu ứng trên người; tâm va chạm với hiệu ứng trúng đòn. `export_godot.anchor` mặc định là điểm này.
- **Camera của bản dựng phải là camera của game**, vì Godot chỉ nhận ảnh phẳng đã nướng. `set_camera` theo `preset`:
  - `top-down` (phi 0,05): game nhìn thẳng từ trên xuống.
  - `three-quarter` (phi 1,1) hoặc `phi` 0,7 đến 0,9: game góc nghiêng từ trên (kiểu ARPG, ref Fire & Ice Slash dùng phi 0,76).
  - `front` / `side`: game đi ngang (side-scroller).
  - `iso` (phi 0,955, theta 45°): game isometric.
- `theta` xoay quanh trục y, `phi` là góc từ đỉnh đầu xuống (0 = nhìn thẳng xuống, π/2 = ngang), `dist` là khoảng cách, `target` là điểm nhìn.
- Với game 2D nhìn từ trên: các vệt chém, vòng phép nằm trên mặt đất dùng `face: "flat"` (ribbon) hoặc mesh không `facing`; lớp cần luôn quay vào người xem (chớp sáng, sao) dùng `face`/`facing: "camera"`.

## 3. Các loại lớp, dùng khi nào

| Lớp | Dùng cho | Không dùng cho |
|---|---|---|
| `ribbon` | Vệt chém, vệt đạn, dải lửa liền, tia sét, sợi xoắn. Cần một path. | Đốm rời |
| `particles` | Tia lửa, mảnh vụn, tàn lửa, sao lấp lánh, khói rời. `emit: "burst"` cho nổ, `"stream"` cho dòng chảy | Dải liền mạch (sprite rời thành chuỗi hạt tròn) |
| `mesh` | Vòng sóng xung kích (`ring`), đĩa phép (`disc` + `noise: "sigil"`), cột sáng (`cylinder`), quả cầu, chớp gai (`spikes`/`burst`) | |
| `screen` | Rung màn hình, chớp màu. Không nướng vào ảnh: khi xuất sang Godot chúng thành tín hiệu `screen_event` | Ánh sáng thật trong cảnh |
| `occluder` | Che phần hiệu ứng nằm sau nhân vật hay dưới sàn (`floor`) | |
| `media` | Ảnh nền thử (`backdrop`) để xem trên nền game; 3D card | Texture của hạt (dùng `import_texture` với `apply`) |
| `manga`, `text` | Phong cách truyện tranh, chữ SFX | Game không theo phong cách đó |

Lớp vẽ sau nằm trên. Thứ tự hay dùng từ dưới lên: ánh sàn → vòng phép → thân hiệu ứng → viền sáng → tia/hạt → chớp.

## 4. Mẫu gần nhất cho từng loại

| Cần làm | Mở mẫu |
|---|---|
| Đòn chém một nhát | Crescent Slash (xanh), Ink Slash (mực) |
| Combo nhiều nhát | Triple Slash |
| Chém hai nguyên tố | Fire & Ice Slash |
| Trúng đòn, nổ nhỏ | Toon Blast, Manga Impact |
| Nổ lớn, thiên thạch | Meteor Strike |
| Cột lửa, phun trào | Flame Pillar, Tidal Geyser |
| Sét | Thunder Strike |
| Băng, đóng băng vùng | Frost Nova |
| Tia laser, chưởng | Nova Beam |
| Đạn bay có đuôi | Arcane Comet |
| Lướt, tăng tốc | Dash Trail, Speed Rush |
| Hồi máu, buff lặp | Mending Aura, Spiral Ward |
| Khiên | Hex Barrier |
| Độc, khói | Toxic Cloud |
| Cổng, vòng phép | Rift Portal, Dr Strange |
| Phép thánh từ trên xuống | Holy Smite |
| Lên cấp, nhận thưởng | Level Up |
| Hút vào tâm | Black Hole |
| Debuff, giận dữ | Menace Aura, Fury Mark |

## 5. Ngân sách độ sáng (lỗi hay gặp nhất)

Mọi lớp mặc định cộng sáng (`additive: 1`). Chồng nhiều lớp sáng thì ra màu trắng và mất màu.

- `intensity`: lớp chính 1,2 đến 2,5; lớp nền và quầng 0,15 đến 0,5; chỉ viền mảnh và tia nhỏ mới lên 3 đến 4.
- `core` (lõi trắng): 0 đến 0,5 cho lớp to; tới 1 chỉ cho viền mảnh.
- Không đặt `#ffffff` ở đầu dải màu của lớp to. Để trắng ở đuôi (phần nóng nhất) và mảnh.
- Bloom mặc định 1,15. Hiệu ứng nhiều lớp: `strength` 0,8 đến 1,05, `threshold` 0,72 đến 0,8.
- Kiểm: trên contact sheet, vùng chồng nhau vẫn phải còn màu chủ đạo. Trắng loá quá ¼ diện tích là hỏng.
- Lớp ở giữa (chớp, tia toả) không được to hơn các phần chính. Hiệu ứng hai nửa: tạm dừng ở khung đẹp nhất, nửa nào cũng phải đọc được.

## 6. Nhịp thời gian

| Loại | Tổng | Nhịp |
|---|---|---|
| Trúng đòn nhỏ | 0,3–0,5 s | lóe 0–0,05 s, toả 0,05–0,2, tan đến hết |
| Đòn chém | 0,5–0,9 s | vung 0–0,15, nhát chém 0,1–0,3, tan 0,3–hết |
| Chiêu lớn, nổ | 1–2 s | gom (anticipation) 0,2–0,5, nổ, dư âm |
| Hào quang, buff | 1,5–4 s, `loop: true` | mọi lớp `loop: true` (hạt `stream`), đầu và cuối khớp nhau |
| Đạn | phần bay lặp + phần nổ riêng | xuất hai cảnh riêng |

- Hiệu ứng một lần: `loop: false` (lab mặc định là `true`, nhớ tắt).
- Khoảnh khắc trúng (hit frame) nên rơi vào 0,1–0,2 s: game cần phản hồi ngay.
- `pathEase: "cubicOut"` cho nhát chém (nhanh rồi chậm). `"expoIn"` cho thứ lao tới.
- Lớp không được kéo dài quá `duration` (`edit` sẽ cảnh báo).

## 7. Những bẫy đã gặp

- **`visCurve` khác `alphaCurve`.** Với mesh và ribbon, `visCurve` điều khiển ăn mòn theo hoa văn (dissolve), không phải độ mờ. Muốn mờ dần đều: `visCurve` phẳng (`"flat"`) và `alphaCurve` giảm dần. Hoa văn `none` + `fill: 1` mà dùng `visCurve` thì tia bị cắt thành khúc cụt.
- **Dải liền thì dùng ribbon.** Lửa, vệt chém bằng hạt sprite sẽ thành chuỗi đốm tròn rời nhau. Hạt chỉ hợp cho tàn lửa, mảnh vụn, tia.
- Ribbon cần `pathId`. `mode: "travel"`: `travel` là phần thời gian đầu ribbon chạy hết path, `tailDelay` là lúc đuôi bắt đầu đuổi (1 = không bao giờ, dải giữ nguyên).
- Hạt `burst`: `dur` của lớp chỉ là cửa sổ phát (0,1 s là đủ); đời hạt là `life`. Toả ra dùng `radial`, `speed` [0,0].
- Tia (streak): `sprite: "streak"` + `stretch` 0,03–0,08 + tốc độ đủ lớn. Không có tốc độ thì tia thành chấm.
- Biểu tượng đơn giản (kiếm, khiên) ghép được từ mesh `cylinder` dẹt. Hình phức tạp: dùng texture (mục 9).
- `figure: true` chỉ để ước lượng cỡ; khi xuất, ma-nơ-canh không bị nướng vào ảnh.
- Contact sheet nằm trên nền đen. Game có nền sáng thì kiểm thêm bằng `render` với `clean: false` sau khi thêm ảnh chụp game làm `media` `backdrop`.

## 8. Màu

- Lấy mã hex từ ref, không đoán. Ba đến năm điểm màu mỗi dải: tối (viền ngoài) → chủ đạo → sáng → (trắng, chỉ lớp mảnh).
- Hai nguyên tố: mỗi nửa một dải riêng, không có màu nào chung giữa hai dải trừ trắng.
- Đổi tông cả hiệu ứng: `recolor` với palette (Blood, Ember, Gold, Toxic, Jade, Frost, Azure, Arcane, Rose, Ash).

## 9. Texture

Dùng khi hình cần chi tiết mà hoa văn sẵn có không làm được: chiếc lá, cánh hoa, biểu tượng, chữ rune, mảnh băng riêng, tia lửa kiểu vẽ tay, hoặc khi chủ dự án đưa texture của game.

- `import_texture` với `apply`:
  - `as: "sprite"` cho lớp particles. Sprite sheet thì thêm `cols`, `rows`, `fps` (0 = chạy hết sheet trong đời một hạt).
  - `as: "pattern"` cho ribbon hoặc mesh: ảnh thay hoa văn, cuộn theo `scroll` và lặp theo `tile`.
- Chuẩn file: PNG; nền đen cho texture cộng sáng (`blackIsClear: true`), hoặc nền trong suốt; vuông, cạnh luỹ thừa của 2 (128, 256, 512); tối đa 1024 (file hiệu ứng lưu ảnh ở cạnh dài 1024). Hoa văn cho ribbon phải liền mép theo chiều ngang (tileable).
- Texture xám (trắng trên đen) + `useColors: false` thì dải màu của lớp tô màu cho nó, đổi màu không cần vẽ lại. Chỉ giữ màu texture (`useColors: true`) khi màu là một phần của hình.
- **Vẽ texture mới bằng AI tạo ảnh** (khi chủ dự án nói "gen", "vẽ lại", hoặc không có texture phù hợp): viết brief có cỡ chính xác, nền đen thuần (#000000) hoặc trong suốt, hình nằm giữa và cách mép ít nhất 8%, không chữ, không bóng đổ, một hình mỗi ô nếu là sheet (ghi rõ số cột × số hàng). Giao cho công cụ tạo ảnh đang có, tự mở ảnh kiểm tra trước khi `import_texture`. Lưu texture gốc vào `textures/` của dự án game hoặc của VFX.LAB, không để trong thư mục tạm.

## 10. Xuất sang Godot (hợp đồng)

`export_godot` nướng toàn bộ timeline thành sprite sheet có alpha và viết cảnh Godot 4:

| File | Nội dung |
|---|---|
| `<tên>.png` | Sprite sheet, các ô đã cắt sát nội dung |
| `<tên>.tscn` | Node gốc (`Node2D` hoặc `Node3D`) có script dựng sẵn: tự phát khi vào cảnh, `play()`, tín hiệu `finished`, tín hiệu `screen_event(shake, freq, flash, duration)`, tự xoá khi xong (hiệu ứng một lần). Con `Sprite` là `AnimatedSprite2D` (2D) hoặc `AnimatedSprite3D` billboard (3D) |
| `<tên>.vfxlab.json` | Bản gốc của hiệu ứng: mở lại bằng `open_effect` với `path` để sửa rồi xuất lại |

- Tên file `snake_case`, thư mục mặc định `res://vfx/<tên>/`. Xuất lại cùng tên thì ghi đè cùng đường dẫn, các cảnh đang dùng tự cập nhật. Không sửa tay file `.tscn` đã xuất: bọc nó trong một cảnh khác nếu cần thêm logic.
- `mode`: `2d` cho game 2D (mặc định); `3d` cho game 3D (billboard, quay theo camera, `pixel_size` đã tính để 1 đơn vị lab = 1 mét Godot).
- `alpha`:
  - `luma` (mặc định): alpha suy từ độ sáng, đúng cho hiệu ứng phát sáng. Đi với `blend: "add"`.
  - `dual`: nướng trên nền đen và trắng để lấy alpha thật. Dùng khi có khói đặc, mực, sơn (`additive` < 0,5). Đi với `blend: "mix"`.
- `fps`: 30 mặc định; 24 hoặc 12 cho phong cách vẽ tay hoặc pixel; 60 chỉ khi chủ dự án cần.
- `max_cell` (cạnh dài một ô): 128 cho tia trúng nhỏ, 256 mặc định, 384–512 cho chiêu cuối chiếm nửa màn hình. Sheet tối đa 2048 cho mobile yếu, 4096 là trần (công cụ sẽ cảnh báo). Sheet quá to thì hạ `fps` trước, rồi mới hạ `max_cell`.
- `anchor`: điểm thế giới trùng gốc node. Hiệu ứng trên người: [0,0,0] (chân). Hiệu ứng trúng đòn: tâm va chạm.
- Cỡ trong game: `PX_PER_UNIT` trong script là số pixel của 1 đơn vị lab. Muốn nhân vật 1,75 đơn vị cao bằng H px trong game thì đặt `scale` của node = H / (1,75 × PX_PER_UNIT).
- Nối rung và chớp trong game:

```gdscript
var fx = preload("res://vfx/fire_ice_slash/fire_ice_slash.tscn").instantiate()
fx.position = hit_position
fx.screen_event.connect(func(shake, freq, flash, dur): camera.shake(shake * fx.PX_PER_UNIT, freq, dur); flash_rect.flash(flash, dur))
add_child(fx)
```

- `verify` (mặc định bật): công cụ chạy Godot headless để import và nạp cảnh, kết quả ở `godot.ok`. `ok: false` hoặc có `errors` thì chưa được báo xong.
- Hiệu ứng nướng sẵn không đổi theo hướng: đòn chém sang trái thì lật node (`scale.x = -1`), không xuất bản thứ hai. Hướng nào không lật được (từ trên so với từ dưới ở góc nghiêng) thì xuất bản riêng và đặt tên theo hướng (`_up`, `_down`).

## 11. Thư viện hiệu ứng của game

`list_effects` trả thêm các hiệu ứng trong `library/` (kèm `library-private/` nếu máy có), mỗi cái có `group`. Bản đi kèm repo là nhóm `cj-procedural`: 14 hiệu ứng Castle Journey (nổ lớn, nổ nhỏ, nổ đôi, tia lửa trúng đòn, khói, bụi, mưa tên trúng, vòng phép tím, cổng hồng, khiên pha lê, hồn ma, cột băng, sét đánh, chữa lành). Máy của chủ dự án còn có các nhóm `rpg-<vũ khí>` (sword, katana, dualblades, greataxe, hammer, gauntlet, bow, shuriken, javelin, staff, orb, spellbook, lyre, scythe, stick, flintlock), `rpg-aura`, `rpg-other`, `cj-sourcevfx` từ thư mục `library-private/`. Mở bằng `open_effect {name, group}`.

- **Dùng làm điểm xuất phát** cho hiệu ứng cùng loại; đây là bản **xấp xỉ**, gần bản gốc với hiệu ứng làm từ sprite. Hiệu ứng dựa trên mô hình 3D và mặt nạ shader giữ nhịp và màu nhưng khác mép và kiểu tan. Phần đã bỏ ghi trong `meta.notes` của hiệu ứng.
- Mỗi hiệu ứng mở với camera dùng khi duyệt, có thể không phải camera game của người dùng: đặt lại `set_camera` theo guide mục 2 trước khi xuất sang Godot.
- Texture nằm trong `textures/` của thư mục thư viện (PNG, tối đa 512 px). Dùng lại hình cho hiệu ứng khác: `import_texture` với đường dẫn file đó.
- Mô hình 3D nhập vào (`prim: "custom"`, trường `mesh`) chỉ dùng được cho lớp `mesh`; tên mô hình có trong `get_schema mesh`.
- Tài nguyên trong `library-private/` có thể thuộc công ty hoặc gói bên thứ ba: không đưa lên repo công khai và hỏi chủ dự án trước khi đưa vào game phát hành.

## 12. Kiểm trước khi báo xong

- [ ] Đã nhìn contact sheet của bản cuối (không phải bản trước đó).
- [ ] Khung đẹp nhất: đọc được hình, còn màu chủ đạo, không loá trắng quá ¼.
- [ ] Nhịp khớp mục 6; `loop` đúng loại.
- [ ] `edit` không còn cảnh báo chưa xử lý.
- [ ] Đã `save_effect`.
- [ ] Nếu xuất Godot: `godot.ok` là `true`, sheet ≤ 2048 (hoặc đã nói lý do), đã xem ảnh preview của sheet trên nền ô cờ.
- [ ] Báo cáo có: video hoặc contact sheet, file Godot, chỗ còn khác ref, chỗ chưa kiểm.
- [ ] Đã tắt máy chủ và trình soạn chạy ẩn (mục 0), hoặc báo cáo có ghi VFX.LAB còn chạy cho chủ dự án xem.
