/**
 * Curated pure text-to-video MiniMax-H3 showcase templates adapted from
 * AtlasCloudAI/awesome-minimax-h3-prompts (CC BY 4.0).
 *
 * Lazy-loaded on demand when the user opens the H3 Inspiration Library so the
 * core Video Studio chunk stays small and fast.
 */
import type { H3PromptTemplate } from "./h3-director.ts";

export const H3_PROMPT_CATALOG: readonly H3PromptTemplate[] = [
  {
    id: "mmh3_052",
    category: "mixed_media",
    official: true,
    titleZh: "傍晚电车 · 杏橙手绘涂鸦变形",
    titleEn: "Evening Tram Hand-Drawn Light Animation",
    summaryZh:
      "实拍末班老电车与逐帧杏橙手绘发光涂鸦融合，15秒连续变形一镜到底（官方标杆）",
    summaryEn:
      "Live-action last tram blended with hand-drawn glowing apricot chalk animation transforming continuously over 15s.",
    promptZh:
      "【参考素材说明】无参考素材（纯文字生成视频）。\n【核心创意】15 秒，16:9 横版视频。将实拍的傍晚老式电车车厢与手绘发光动画融合：空荡末班电车车厢里，乘客用手机单手临时拍摄，遇到手绘杏橙色发光线在车厢里连续变形（车票→纸燕子→毛毛虫→箭头→小帆船→迷你电车→蜗牛→雨伞→小鱼→整车晚霞云海），最后回到车票碎成纸屑。整体生活感、怀旧、温柔而略带哀愁。\n【画面过程描述】0〜3 秒- 正向：实拍镜头从拍摄者指尖在起雾车窗上随手画弧线开始。指尖离开，雾痕变成杏橙手绘发光线（蜡笔粉笔混合质感），先贴指尖→绕食指→落掌心卷成车票→被另一手按住→折成扁平纸燕子→沿右侧扶手环飞走。相机慢半拍追，先拍空掌和倒影，再匆忙右晃。- 反向：不要平稳广告式构图。3〜6 秒- 正向：纸燕子绕吊环飞一圈，尾巴勾住扶手环轻晃发出塑料碰撞声。拍摄者伸手想稳扶手环，纸燕子掠手背散成一串手绘逗号→首尾相连聚成发光毛毛虫→沿座椅靠背爬行（留杏橙粉末）→拍摄者弯腰看时拉直成涂鸦箭头→指完塌成小帆船沿座椅缝滑走。相机迟一步推进，运动模糊+短暂失焦。- 反向：不要新角色出现，所有形态必须首尾相连。6〜10 秒- 正向：小帆船滑地板、借电车晃动漂移、拖粉笔灰杏橙线→拍摄者伸脚挡+手捞→船从指鞋间溜过撞半卷车票→卷轴滚动→船被卷入又从另一侧钻出变成 2 节迷你手绘电车（车头保留船尖、车窗像毛毛虫点）→沿地板黑色缝线行驶→冲到路线图下车头一抬变扁平蜗牛（壳像车轮、身体拉长成车票线）→爬上金属立柱、回头抖触角催拍摄者追。- 反向：不要立体 CG。10〜13 秒- 正向：蜗牛触角碰车门按钮→按钮周围亮起杏橙手绘光圈→拍摄者想按→光圈弹开拉长蜗牛→变手绘小雨伞（伞面保留蜗牛壳螺旋和迷你电车窗点）→贴车门玻璃下滑、伞尖敲门缝（门缝街灯变成摇晃发光线）→伞翻面变带铃铛尾巴手绘鱼（鱼身如伞面、尾如车票虚线）→游到下方用尾巴扫拍摄者手腕（留下杏橙手环痕迹）→拍摄者后退撞座椅、镜头一歪再追车厢中央。- 反向：不要恐怖怪物化、不要扑咬。13〜15 秒- 正向：手绘鱼从车门玻璃散开→所有线迹沿窗玻璃、地板木纹、座椅缝、扶手环、路线图、天花板灯罩蔓延→整节车厢变巨大夕阳云海（窗铺晚霞、地板变发光小河、扶手环变圆月、路线图扩散成涂鸦小镇、天花板垂云带）→拍摄者后退伸手→空中云带落掌心变回车票→轻轻颤抖打喷嚏→满车厢晚霞线散成小纸屑→一片贴镜头边缘、另一只慢半拍小纸燕子从座椅缝钻出飞错方向笨拙掉到拍摄者手心→画面在温柔余韵中结束。- 反向：不要切镜到别的场景、不要凭空的恐怖元素。\n【整体要求补充】\n▍手绘动画风格（贯穿全片）- 始终是平面逐帧手绘发光涂鸦，不是立体角色或 CG 生物- 线条粗细、轮廓、填色每帧轻微变化，边缘有蜡笔/粉笔/彩色铅笔/粗糙笔刷/粉彩毛边- 涂色不均，有擦痕、颗粒、手工重画感- 中心色：杏橙、暖橘、淡奶白、少量柔和金- 发光柔和，只在玻璃/金属扶手/旧布座椅/木纹地板边缘留弱光晕，不强烈照亮实拍空间- 每次变形保留前一形态痕迹（雾痕弧线、车票虚线边、纸燕子翅膀、毛毛虫圆点、小帆船船头、迷你电车车窗、蜗牛壳螺旋、雨伞伞面、小鱼尾巴）—— 让观众感到是同一存在连续变形，不是新角色\n▍相机节奏（贯穿全片）- 始终比手绘动画慢半拍- 动画先逃向扶手环/座椅缝/地板木纹/路线图/车门玻璃/车厢中央，相机再迟疑平移/低头/抬头/前进/后退追- 不提前构图，不让动画稳定居中，不平稳展示电车内饰- 保留：手持手机抖动、电车行驶摇晃、走路追赶的上下起伏、靠近玻璃的短暂失焦、窗外街灯曝光跳动、自然运动模糊- 像拍摄者真的在同一节车厢里一路追着它移动\n▍禁止项（贯穿全片）- 禁止精密 3DCG、毛绒玩具风、三维渲染、平滑霓虹管、均匀矢量线、完成度过高的动态图形- 禁止电影感过强的布光、广告摄影式整洁构图、过度景深虚化- 禁止字幕、标志、背景音乐- 禁止突然切到别的场景- 禁止前形态消失后新角色凭空出现- 禁止巨大眼睛、裂嘴、牙齿、威吓、扑咬、突然黑屏、跳吓、恐怖怪物化- 最后的空间变形必须仍由手绘发光线条构成，可以奇妙梦幻不可思议，但保持温柔、怀旧、可爱、生活化、温柔而略带哀愁。\n▍环境音（贯穿全片）- 只使用老式电车车厢内的真实声音：车轮与轨道的低沉摩擦声、车厢轻微摇晃声、扶手环碰撞声、车门按钮细小机械声、纸质车票摩擦声、布面座椅被碰到的声音、拍摄者小声惊呼和急促脚步声- 手绘动画声音：极轻的粉笔摩擦声、玻璃上滑动的细小刮擦声、柔软电子颤音、短促滑稽的鸣叫声",
    promptEn:
      "【Reference Material Note】No reference material (pure text generation video).\n【Core Concept】15 seconds, 16:9 horizontal video. Blend live-action footage of an evening old-style tram carriage with hand-drawn glowing animation: In an empty last-tram carriage, a passenger films with one hand on a phone, encountering a hand-drawn apricot-orange glowing line that continuously transforms in the carriage (ticket → paper swallow → caterpillar → arrow → small sailboat → mini tram → snail → umbrella → small fish → whole carriage sunset cloud sea), finally returning to the ticket shattering into paper scraps. Overall feeling: lifelike, nostalgic, gentle, and slightly melancholic.\n【Scene Process Description】0~3 seconds - Forward: Live-action shot starts from the shooter's fingertip casually drawing an arc on a fogged window. The fingertip leaves, the fog trace turns into an apricot-orange hand-drawn glowing line (crayon chalk mixed texture), first sticks to fingertip → wraps around index finger → falls into palm and curls into a ticket → is pressed by the other hand → folded into a flat paper swallow → flies away along the right-hand grab rail. Camera follows half a beat late, first filming the empty palm and reflection, then hurriedly sways right. - Reverse: Do not use steady, advertisement-style composition.\n3~6 seconds - Forward: The paper swallow circles the hanging ring once, its tail hooks the grab rail and lightly sways making a plastic collision sound. The shooter reaches out to steady the grab rail, the paper swallow brushes the back of the hand and scatters into a string of hand-drawn commas → connects head to tail to form a glowing caterpillar → crawls along the seat back (leaving apricot-orange powder) → when the shooter bends to look, it stretches into a doodle arrow → after pointing, collapses into a small sailboat and slides away along the seat seam. Camera pushes in a step late, motion blur + brief out-of-focus. - Reverse: Do not introduce new characters; all forms must connect head to tail.\n6~10 seconds - Forward: The small sailboat slides on the floor, drifts using the tram's sway, trailing chalk-dust apricot-orange line → the shooter extends foot to block + hand to scoop → the boat slips between fingers and shoes, hits a half-rolled ticket → scroll rolls → the boat is rolled in and emerges from the other side turning into a 2-car mini hand-drawn tram (tram head retains boat tip, windows resemble caterpillar dots) → travels along the floor's black seam line → rushes to the route map, the tram head lifts turning into a flat snail (shell like wheel, body stretches into ticket line) → climbs a metal pole, looks back shaking antennae urging the shooter to chase. - Reverse: Do not use 3D CG.\n10~13 seconds - Forward: The snail's antennae touch the door button → an apricot-orange hand-drawn light circle lights up around the button → the shooter tries to press → the light circle bounces open, stretching the snail → turns into a hand-drawn small umbrella (umbrella surface retains snail shell spiral and mini tram window dots) → sticks to the door glass sliding down, umbrella tip knocks on door seam (streetlight from door seam becomes swaying glowing line) → umbrella flips over turning into a hand-drawn fish with bell tail (fish body like umbrella surface, tail like ticket dotted line) → swims below using tail to brush the shooter's wrist (leaving an apricot-orange bracelet trace) → the shooter steps back hitting a seat, the camera tilts then chases to the carriage center. - Reverse: Do not make it horror monster-like, no pouncing or biting.\n13~15 seconds - Forward: The hand-drawn fish disperses from the door glass → all line traces spread along the window glass, floor wood grain, seat seams, grab rails, route map, ceiling lampshade → the entire carriage turns into a huge sunset cloud sea (windows spread with sunset glow, floor becomes glowing small river, grab rails become full moon, route map diffuses into doodle town, ceiling hangs cloud ribbons) → the shooter steps back reaching out → a cloud ribbon from the air falls into palm turning back into a ticket → gently trembles and sneezes → the full carriage sunset lines scatter into small paper scraps → one sticks to the lens edge, another slow half-beat small paper swallow emerges from a seat seam flying the wrong way clumsily falling into the shooter's palm → the scene ends in gentle lingering charm. - Reverse: Do not cut to other scenes, no凭空恐怖元素.\n【Overall Requirements Supplement】\n▍Hand-drawn Animation Style (Throughout the Film) - Always flat, frame-by-frame hand-drawn glowing doodles, not 3D characters or CG creatures - Line thickness, outline, fill color slightly change each frame, edges have crayon/chalk/colored pencil/rough brush/pastel fuzziness - Uneven coloring, with erasure marks, grain, hand-redrawn feel - Core colors: Apricot-orange, warm orange, light creamy white, a little soft gold - Glow is soft, only leaves weak halos on glass/metal grab rails/old fabric seats/wood grain floor edges, does not strongly illuminate the live-action space - Each transformation retains traces of the previous form (fog trace arc, ticket dotted edge, paper swallow wings, caterpillar dots, small sailboat bow, mini tram windows, snail shell spiral, umbrella surface, small fish tail) — let the audience feel it's the same existence continuously transforming, not new characters\n▍Camera Rhythm (Throughout the Film) - Always half a beat slower than the hand-drawn animation - The animation first escapes towards grab rails/seat seams/floor wood grain/route map/door glass/carriage center, then the camera hesitantly pans/looks down/looks up/advances/retreats to chase - Do not pre-compose shots, do not keep the animation steadily centered, do not steadily display the tram interior - Retain: handheld phone shake, tram travel sway, walking chase up-down movement, brief out-of-focus near glass, exposure flicker from streetlights outside window, natural motion blur - As if the shooter is really moving in the same carriage chasing it\n▍Prohibitions (Throughout the Film) - Prohibit precise 3DCG, plush toy style, 3D rendering, smooth neon tubes, uniform vector lines, overly polished motion graphics - Prohibit overly cinematic lighting, advertisement photography-style clean composition, excessive depth of field blur - Prohibit subtitles, logos, background music - Prohibit sudden cuts to other scenes - Prohibit previous form disappearing and new characters appearing out of thin air - Prohibit huge eyes, split mouths, teeth, intimidation, pouncing, biting, sudden black screens, jump scares, horror monster-ization - The final spatial transformation must still be composed of hand-drawn glowing lines, can be fantastical and dreamlike, but maintain gentleness, nostalgia, cuteness, lifelike feel, gentle and slightly melancholic.\n▍Ambient Sound (Throughout the Film) - Only use real sounds from inside the old-style tram carriage: low rumble of wheels on tracks, slight carriage swaying sounds, grab rail collision sounds, door button small mechanical sounds, paper ticket friction sounds, fabric seat being touched sounds, shooter's soft exclamations and hurried footsteps - Hand-drawn animation sounds: very light chalk friction sounds, small scraping sounds on glass, soft electronic tremolo, short comical chirping sounds",
    seconds: 15,
    pacing: "single_take",
    audioMode: "ambient_only",
    author: "MiniMax",
    videoUrl:
      "https://static.atlascloud.ai/model/example/minimax-h3/MiTub4mPgocHttxgdp0cVvbxnee.mp4",
    tags: ["官方标杆", "手绘融合", "一镜到底", "纯环境音"],
  },
  {
    id: "mmh3_007",
    category: "mixed_media",
    official: true,
    titleZh: "傍晚小厨房 · 手绘发光动画融合",
    titleEn: "Evening Kitchen Glow Animation Fusion",
    summaryZh: "夕阳余晖下的生活感小厨房实拍 + 手机手持质感 + 柔和手绘发光动画",
    summaryEn:
      "Dusk kitchen live-action handheld footage fused with gentle glowing hand-drawn animation.",
    promptZh:
      "15秒、16:9横向视频。将傍晚小厨房的真人实拍与手绘发光动画融合在一起的影像。夕阳余晖还残留在窗边，生活感十足的小厨房里有一张旧木桌、洗到一半的马克杯、略微起雾的玻璃瓶，以及悬挂着的抹布。画面带有像用智能手机单手拍摄一样的细微手抖、近距离对焦时的犹豫、逆光造成的曝光波动，以及暗部略显粗糙的噪点。不要像广告影像那样精心整理，而是要呈现出像是在家中慌忙拍下某个不可思议事件的自然质感。禁止出现巨大的眼睛、裂开的嘴、獠牙、威吓、扑袭动作、突然黑屏和跳吓。声音只使用厨房室内环境声、抹布摩擦声、马克杯轻微碰撞声、水龙头水滴声、拍摄者的脚步声与轻微呼吸声，以及手绘生物柔和的电子音和小小的叫声。",
    promptEn:
      "15-second, 16:9 horizontal video. An image that fuses live-action footage of a small kitchen at dusk with hand-drawn glowing animation. The last rays of the setting sun linger by the window, in a kitchen full of life with an old wooden table, a half-washed mug, a slightly foggy glass bottle, and a hanging dishcloth. The shot has subtle hand tremors as if filmed one-handed with a smartphone, hesitation during close-up focusing, exposure fluctuations from backlighting, and slightly rough noise in the shadows. Do not look meticulously arranged like a commercial; instead, present a natural quality as if hurriedly filming an incredible event at home. Prohibit huge eyes, split mouths, fangs, intimidation, pouncing actions, sudden black screens, and jump scares. Sound uses only indoor kitchen ambient noise, dishcloth friction, slight mug clinking, faucet water drips, the photographer's footsteps and light breathing, and the hand-drawn creature's soft electronic sounds and tiny cries.",
    seconds: 15,
    pacing: "single_take",
    audioMode: "ambient_only",
    author: "MiniMax",
    videoUrl:
      "https://static.atlascloud.ai/model/example/minimax-h3/YVLnb4hFSoMrBHxQXpPcGHRcnLg.mp4",
    tags: ["官方案例", "实拍×手绘", "生活感"],
  },
  {
    id: "mmh3_008",
    category: "mixed_media",
    official: true,
    titleZh: "深夜自助洗衣店 · 光效涂鸦混合",
    titleEn: "Late-Night Laundromat Glow Animation Mix",
    summaryZh: "荧光灯微微频闪的深夜自助洗衣店实拍，叠加怀旧手绘发光涂鸦",
    summaryEn:
      "Quiet late-night laundromat with flickering fluorescent lights and nostalgic glowing doodles.",
    promptZh:
      "15 秒、16:9 横版短视频。实拍深夜自助洗衣店场景，融合手绘发光动画的混合影像。一间小型自助洗衣店，荧光灯微微频闪，店内摆放着运转中的洗衣机、塑料洗衣篮、老旧长椅，地面散落一只袜子，整体空间安静，带着淡淡的怀旧氛围感。手持手机单手拍摄质感，画面抖动明显；白色荧光灯造成曝光忽明忽暗；玻璃表面带有环境反光；镜头靠近物体时对焦存在延迟。画面不要像商业广告一样精致规整，整体质感如同深夜偶然闯入、追着奇异幻象随手拍下的真实纪实感。",
    promptEn:
      "15-second, 16:9 horizontal short video. Live-action footage of a late-night laundromat scene, fused with hand-drawn glowing animation in a mixed image. A small self-service laundromat, fluorescent lights flickering slightly, with running washing machines, plastic laundry baskets, an old bench, a sock scattered on the floor; the overall space is quiet with a faint nostalgic atmosphere. Handheld smartphone one-handed shooting texture, noticeable image shake; white fluorescent lights cause exposure to flicker; glass surfaces have environmental reflections; focus has a delay when the lens gets close to objects. The shot should not look refined and neat like a commercial ad; the overall texture should feel like real documentary footage casually shot while chasing a strange vision after accidentally entering late at night.",
    seconds: 15,
    pacing: "single_take",
    audioMode: "ambient_only",
    author: "MiniMax",
    videoUrl:
      "https://static.atlascloud.ai/model/example/minimax-h3/YM89bFxw3oRB37xzw8TcG9H1nCg.mp4",
    tags: ["官方案例", "实拍×手绘", "怀旧夜景"],
  },
  {
    id: "mmh3_015",
    category: "motion_graphics",
    official: true,
    titleZh: "高端平面动态图形品牌片",
    titleEn: "High-End Motion Graphics Brand Film",
    summaryZh: "精准屏幕文字 + 高端几何动态图形（MG 动画）AI 品牌宣传片",
    summaryEn:
      "Flat high-end motion graphics AI brand film with exact on-screen typography.",
    promptZh:
      "为 AI 品牌“MiniMax H3”创作一支15秒高端平面动态图形品牌影片。【必须准确显示的文字】品牌名称：MiniMax H3\n品牌 Slogan：Intelligence With Everyone\n除以上两组文字外，画面中不得出现任何其他可读文字。\n【核心创意】“One becomes everyone.”\n智能从一个微小节点出发，通过连接、共享与共同生长，形成属于每个人的开放智能网络。\n以三种基础元素建立一套原创品牌视觉系统：",
    promptEn:
      'Create a 15-second high-end flat motion graphics brand film for the AI brand "MiniMax H3". [Text that must be accurately displayed] Brand Name: MiniMax H3\nBrand Slogan: Intelligence With Everyone\nApart from the above two sets of text, no other readable text should appear in the visuals.\n[Core Concept] "One becomes everyone."\nIntelligence starts from a tiny node, and through connection, sharing, and co-growth, forms an open intelligence network belonging to everyone.\nEstablish an original brand visual system using three basic elements:',
    seconds: 15,
    pacing: "fast_cuts",
    audioMode: "cinematic_score",
    author: "MiniMax",
    videoUrl:
      "https://static.atlascloud.ai/model/example/minimax-h3/CgaIbUb5yo9wCQxEKLdcbBISnbr.mp4",
    tags: ["官方案例", "MG动画", "精准文字", "品牌片"],
  },
  {
    id: "mmh3_016",
    category: "motion_graphics",
    official: true,
    titleZh: "纯黑背景 · 中文动态字体实验",
    titleEn: "Chinese Dynamic Typography Experiment",
    summaryZh: "纯黑画布上白字+暗红错位的高密度中文动态排版短片，极简视觉冲击",
    summaryEn:
      "High-density kinetic Chinese typography on pure black with crisp white & dark red accents.",
    promptZh:
      "整体为完全黑色背景上的中文动态字体实验影像。画面中只允许出现白色中文文字，以及极少量深红色文字错位或强调。不得出现人物、风景、照片、插画、图标、商品、Logo、3D 物体、英文标题、固定 UI、编号、计时器、边框、网格或任何装饰性图形。这不是普通字幕视频，而是以“中文文字本身”为唯一主角的高密度动态排版短片。文字在漆黑平面上高速出现、放大、旋转、压缩、碰撞、分解、增殖、反转、重组。整体风格像平面设计师制作的中文动态字体实验影像、文字运动 showreel、音乐活动开场视觉。气质黑暗、冷静、锋利、理性、无机质，略带攻击性，但保持高级、克制、统一。",
    promptEn:
      'Overall, it is an experimental video of Chinese dynamic typography on a completely black background. Only white Chinese text is allowed in the frame, with a minimal amount of dark red text for misalignment or emphasis. No characters, scenery, photos, illustrations, icons, products, logos, 3D objects, English titles, fixed UI, numbers, timers, borders, grids, or any decorative graphics are allowed. This is not an ordinary subtitle video, but a high-density kinetic typography short film with "Chinese text itself" as the sole protagonist. The text rapidly appears, enlarges, rotates, compresses, collides, decomposes, proliferates, inverts, and reorganizes on the dark plane. The overall style resembles Chinese dynamic typography experimental videos, text motion showreels, or opening visuals for music events made by graphic designers. The temperament is dark, calm, sharp, rational, inorganic, slightly aggressive, but maintains a high-end, restrained, and unified feel.',
    seconds: 10,
    pacing: "fast_cuts",
    audioMode: "ambient_only",
    author: "MiniMax",
    videoUrl:
      "https://static.atlascloud.ai/model/example/minimax-h3/JuTJbsEbpo68VNxn2wGcR6kUnvh.mp4",
    tags: ["官方案例", "动态字体", "极简实验"],
  },
  {
    id: "x_2131017917219107199",
    category: "cinema",
    titleZh: "雨夜穿行千本鸟居门廊",
    titleEn: "Gliding Through Torii Gates at Night",
    summaryZh: "镜头平滑前推穿过红色鸟居隧道，步入细雨灯笼照亮的日式神社庭院",
    summaryEn:
      "Forward glide through illuminated red torii gates emerging into a rain-kissed Japanese shrine courtyard.",
    promptZh:
      "A cinematic, forward-moving camera shot gliding through a tunnel of traditional Japanese red torii gates at night, emerging into a serene shrine courtyard during a gentle rainfall with glowing lanterns and maple trees.",
    promptEn:
      "A cinematic, forward-moving camera shot gliding through a tunnel of traditional Japanese red torii gates at night, emerging into a serene shrine courtyard during a gentle rainfall with glowing lanterns and maple trees.",
    seconds: 10,
    pacing: "single_take",
    audioMode: "ambient_only",
    author: "rollacode",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2131017917219107199.mp4",
    tags: ["推镜", "雨夜", "东方美学"],
  },
  {
    id: "x_2089805804908036453",
    category: "cinema",
    titleZh: "哥特大厅烛光芭蕾舞者",
    titleEn: "Ballerina in Candlelit Gothic Hall",
    summaryZh: "烛光摇曳与满月彩绘玻璃映照下的哥特大厅，芭蕾舞者电影感旋转起舞",
    summaryEn:
      "Photorealistic ballerina dancing in a candlelit gothic hall beneath moonlit stained-glass arches.",
    promptZh:
      "A cinematic, photorealistic video of an elegant ballerina dancing inside a grandiose gothic hall illuminated by warm candlelight and a glowing full moon visible through a massive stained-glass arch window. She wears a magnificent dark blue and",
    promptEn:
      "A cinematic, photorealistic video of an elegant ballerina dancing inside a grandiose gothic hall illuminated by warm candlelight and a glowing full moon visible through a massive stained-glass arch window. She wears a magnificent dark blue and",
    seconds: 10,
    pacing: "auto",
    audioMode: "cinematic_score",
    author: "Talia",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2089805804908036453.mp4",
    tags: ["电影质感", "逆光光影", "舞蹈"],
  },
  {
    id: "x_2132125932349444533",
    category: "cinema",
    titleZh: "F1 摩纳哥大奖赛街道极速追踪",
    titleEn: "Formula 1 Monaco Grand Prix Race",
    summaryZh: "海滨街道赛道 F1 赛车贴墙高速过弯、轮胎热浪与低角度追踪拍摄",
    summaryEn:
      "High-speed Formula 1 cars roaring through Monaco street corners with low tracking shots.",
    promptZh:
      "A cinematic shot of a modern dark green and gold Formula 1 racing car speeding through the tight corners of the Monaco Grand Prix circuit. The track is lined with metal guardrails and cheering crowds of spectators. In the background, elegant Mediterranean architecture climbs the hillside, and the blue harbor is dotted with luxurious yachts under a clear, bright sky. The camera pans dynamically with the roaring car, capturing the motion blur of the fast wheels and the shimmering sunlight reflecting off the asphalt and the vehicle's glossy body.",
    promptEn:
      "A cinematic shot of a modern dark green and gold Formula 1 racing car speeding through the tight corners of the Monaco Grand Prix circuit. The track is lined with metal guardrails and cheering crowds of spectators. In the background, elegant Mediterranean architecture climbs the hillside, and the blue harbor is dotted with luxurious yachts under a clear, bright sky. The camera pans dynamically with the roaring car, capturing the motion blur of the fast wheels and the shimmering sunlight reflecting off the asphalt and the vehicle's glossy body.",
    seconds: 10,
    pacing: "fast_cuts",
    audioMode: "ambient_only",
    author: "John Byron Hanby, IV",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2132125932349444533.mp4",
    tags: ["高速追踪", "赛车", "轰鸣音效"],
  },
  {
    id: "x_2130505140033458433",
    category: "cinema",
    titleZh: "电影发光粒子片头序列",
    titleEn: "Cinematic Title Sequence with Glowing Particles",
    summaryZh: "电影感发光粒子轨迹流动汇聚为精致片名排版的片头动画",
    summaryEn:
      "Atmospheric cinema title sequence with luminous particle trails forming crisp typography.",
    promptZh:
      "A cinematic title sequence on a pure black background, featuring four glowing particle trails sweeping inward from the corners to form a central burst of light, which then settles into the glowing, starry typography of the title The Girl Made of Almost.",
    promptEn:
      "A cinematic title sequence on a pure black background, featuring four glowing particle trails sweeping inward from the corners to form a central burst of light, which then settles into the glowing, starry typography of the title The Girl Made of Almost.",
    seconds: 10,
    pacing: "auto",
    audioMode: "cinematic_score",
    author: "BRIMELOW",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2130505140033458433.mp4",
    tags: ["片头包装", "粒子特效", "电影标题"],
  },
  {
    id: "x_2132720835488272633",
    category: "cinema",
    titleZh: "深海古雕像苏醒 · 暗黑奇幻史诗",
    titleEn: "Underwater Statue Awakens as Deity",
    summaryZh: "海底巨型石像苏醒、双眸燃火、体表裂开炽热能量纹的暗黑史诗大片",
    summaryEn:
      "Submerged colossus awakens on the ocean floor with fiery eyes and glowing energy fissures.",
    promptZh:
      "A close-up cinematic shot of an ancient stone statue submerged deep underwater, covered in barnacles and glowing runes. The camera slowly zooms out as the statue's eyes glow bright golden-orange and cracks of fiery energy spread across its face. Bubbles rise from the stone as it awakens, revealing a colossal deity with serpentine hair and chains sitting among ruins on the ocean floor, dark fantasy style.",
    promptEn:
      "A close-up cinematic shot of an ancient stone statue submerged deep underwater, covered in barnacles and glowing runes. The camera slowly zooms out as the statue's eyes glow bright golden-orange and cracks of fiery energy spread across its face. Bubbles rise from the stone as it awakens, revealing a colossal deity with serpentine hair and chains sitting among ruins on the ocean floor, dark fantasy style.",
    seconds: 10,
    pacing: "auto",
    audioMode: "cinematic_score",
    author: "H3 BATCH ⚡ AI Video Lab",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2132720835488272633.mp4",
    tags: ["史诗特效", "深海", "暗黑奇幻"],
  },
  {
    id: "x_2088312253288255649",
    category: "scifi",
    titleZh: "赛博朋克全息影像分析室",
    titleEn: "Cyberpunk Hologram Analysis Room",
    summaryZh: "暗调高科技实验室中，研究员手持平板绕行观察等身全息投影",
    summaryEn:
      "Researcher with tablet walks around a life-size volumetric hologram in a dark high-tech lab.",
    promptZh:
      "integrated_multimodal_description: photorealistic dark cyberpunk sci-fi sequence. A woman holds a futuristic tablet while slowly walking around a life-size holographic human figure projected upright in the center of a dark high-tech room.",
    promptEn:
      "integrated_multimodal_description: photorealistic dark cyberpunk sci-fi sequence. A woman holds a futuristic tablet while slowly walking around a life-size holographic human figure projected upright in the center of a dark high-tech room.",
    seconds: 10,
    pacing: "single_take",
    audioMode: "ambient_only",
    author: "FoldingEnd A.I.",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2088312253288255649.mp4",
    tags: ["科幻写实", "全息UI", "环绕运镜"],
  },
  {
    id: "x_2089782588210852101",
    category: "scifi",
    titleZh: "霓虹雨夜跑车变身机甲",
    titleEn: "Sports Car Transforms into Mecha",
    summaryZh:
      "湿滑霓虹街头疾驰的黑色跑车实时机械变形为重装机甲，火花与倒影拉满",
    summaryEn:
      "Black sports car speeding down neon wet asphalt transforms seamlessly into a towering mecha.",
    promptZh:
      "A continuous, cinematic tracking shot of a sleek, midnight black sports car with glowing neon cyan trim speeding down a wet, neon-lit city street at night. The car seamlessly transforms into a towering, fully articulated mecha suit while maintaining forward momentum, with mechanical parts unfolding and reassembling in a fluid, dynamic motion. The scene is rendered in a hyper-realistic, detailed style with motion blur, lens flares, and reflections on the wet asphalt.",
    promptEn:
      "A continuous, cinematic tracking shot of a sleek, midnight black sports car with glowing neon cyan trim speeding down a wet, neon-lit city street at night. The car seamlessly transforms into a towering, fully articulated mecha suit while maintaining forward momentum, with mechanical parts unfolding and reassembling in a fluid, dynamic motion. The scene is rendered in a hyper-realistic, detailed style with motion blur, lens flares, and reflections on the wet asphalt.",
    seconds: 10,
    pacing: "fast_cuts",
    audioMode: "cinematic_score",
    author: "Iqra Saifi",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2089782588210852101.mp4",
    tags: ["机械变形", "赛博雨夜", "好莱坞特效"],
  },
  {
    id: "x_2133175279757484395",
    category: "scifi",
    titleZh: "暮光湿滑跑道 · 巨型飞船起飞",
    titleEn: "Sci-Fi Spaceship Takeoff at Twilight",
    summaryZh: "暮色薄雾中男子手势指挥巨型星舰点火悬停并轰鸣升空，史诗比例感",
    summaryEn:
      "Massive futuristic spacecraft hovers and lifts off a wet twilight tarmac under hand command.",
    promptZh:
      "Cinematic sci-fi scene of a man commanding a massive futuristic military spaceship as it hovers and takes off from a wet asphalt tarmac during twilight, dynamic camera panning from the roaring thrusters and steam to a medium close-up of a determined man in a long coat raising his hand, creating a high-end cinematic atmosphere with dramatic moody lighting, mist, and epic proportions.",
    promptEn:
      "Cinematic sci-fi scene of a man commanding a massive futuristic military spaceship as it hovers and takes off from a wet asphalt tarmac during twilight, dynamic camera panning from the roaring thrusters and steam to a medium close-up of a determined man in a long coat raising his hand, creating a high-end cinematic atmosphere with dramatic moody lighting, mist, and epic proportions.",
    seconds: 10,
    pacing: "auto",
    audioMode: "cinematic_score",
    author: "kay",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2133175279757484395.mp4",
    tags: ["星舰航天", "史诗比例", "引擎轰鸣"],
  },
  {
    id: "x_2132468649181262270",
    category: "scifi",
    titleZh: "具身智能 · 机械臂实验室分屏网格",
    titleEn: "Robotic Arm Lab Manipulation Grid",
    summaryZh: "多画面分屏展示精密机械臂执行抓取、装配与协同操作的具身智能演示",
    summaryEn:
      "Multi-panel showcase of dexterous robotic arms executing precise lab manipulation tasks.",
    promptZh:
      "A grid of multiple video clips showcasing robotic arms performing various tasks in laboratory settings, demonstrating fine-grained instruction following, bimanual coordination, and zero-shot in-context learning.",
    promptEn:
      "A grid of multiple video clips showcasing robotic arms performing various tasks in laboratory settings, demonstrating fine-grained instruction following, bimanual coordination, and zero-shot in-context learning.",
    seconds: 10,
    pacing: "auto",
    audioMode: "ambient_only",
    author: "Juncheng Mu",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2132468649181262270.mp4",
    tags: ["具身智能", "机械臂", "科技演示"],
  },
  {
    id: "x_2132490068006957147",
    category: "scifi",
    titleZh: "暗红科技线条 · AI 视觉交互界面",
    titleEn: "High-Tech AI Interface with Red Lines",
    summaryZh:
      "深红暗黑底色上流线型发光红线与实时机器人视觉面板的科技感界面动画",
    summaryEn:
      "Sleek dark-red futuristic AI dashboard connecting robotic vision feeds with glowing red lines.",
    promptZh:
      "A high-tech digital interface with multiple video feeds connected by glowing red lines converges toward a central target reticle, transitioning to showcase various AI demo panels with text overlays and glowing UI elements on a dark red background.",
    promptEn:
      "A high-tech digital interface with multiple video feeds connected by glowing red lines converges toward a central target reticle, transitioning to showcase various AI demo panels with text overlays and glowing UI elements on a dark red background.",
    seconds: 8,
    pacing: "fast_cuts",
    audioMode: "ambient_only",
    author: "Weiyang Jin",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2132490068006957147.mp4",
    tags: ["科技UI", "数据可视化", "机器人"],
  },
  {
    id: "x_2130741642047185215",
    category: "scifi",
    titleZh: "蒸汽朋克实验室 · 发光水母",
    titleEn: "Steampunk Lab & Bioluminescent Jellyfish",
    summaryZh: "黄铜机械与玻璃器皿林立的蒸汽朋克实验室，发光水母漂浮其间",
    summaryEn:
      "Steampunk brass laboratory illuminated by a floating bioluminescent jellyfish.",
    promptZh:
      "A cinematic shot of a young woman wearing a black leather corset standing in a steampunk laboratory filled with pipes, gauges, and glowing green liquid in glass containers, while a glowing bioluminescent jellyfish floats in the air nearby, camera slowly tracking around the woman as she turns to look at the jellyfish.",
    promptEn:
      "A cinematic shot of a young woman wearing a black leather corset standing in a steampunk laboratory filled with pipes, gauges, and glowing green liquid in glass containers, while a glowing bioluminescent jellyfish floats in the air nearby, camera slowly tracking around the woman as she turns to look at the jellyfish.",
    seconds: 10,
    pacing: "single_take",
    audioMode: "ambient_only",
    author: "ChainedBear",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2130741642047185215.mp4",
    tags: ["蒸汽朋克", "生物发光", "复古科幻"],
  },
  {
    id: "x_2131781409752641793",
    category: "commercial",
    titleZh: "高速商业微距 · 可乐杯冰块飞溅",
    titleEn: "Cola Glass Ice Cube Splash Commercial",
    summaryZh: "吧台暖光散景下冰块落入可乐杯激起晶莹水花，电影级慢动作物理质感",
    summaryEn:
      "Slow-motion close-up of an ice cube splashing dramatically into a chilled cola glass.",
    promptZh:
      "A hand drops an ice cube into a tall glass filled with dark cola and ice cubes on a wooden bar counter, causing a dramatic splash with droplets flying into the air, cinematic lighting, warm pub background with bokeh, realistic slow-motion physics, 4k resolution.",
    promptEn:
      "A hand drops an ice cube into a tall glass filled with dark cola and ice cubes on a wooden bar counter, causing a dramatic splash with droplets flying into the air, cinematic lighting, warm pub background with bokeh, realistic slow-motion physics, 4k resolution.",
    seconds: 5,
    pacing: "single_take",
    audioMode: "ambient_only",
    author: "ClipStudios.AI",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2131781409752641793.mp4",
    tags: ["产品广告", "高速慢动作", "物理水花"],
  },
  {
    id: "x_2097837462512951458",
    category: "commercial",
    titleZh: "未来主义豪华概念车商业大片",
    titleEn: "Futuristic Hyper-Real Car Commercial",
    summaryZh: "极简建筑光影与车身反光流转的超写实豪华概念车商业广告",
    summaryEn:
      "Ultra-realistic futuristic luxury car commercial with sweeping reflections and sleek mood.",
    promptZh:
      "A hyper-realistic, photorealistic 8K CGI advertisement sequence for a futuristic luxury electric concept sports car, styled like a high-end commercial with a sleek, powerful, and sophisticated mood.",
    promptEn:
      "A hyper-realistic, photorealistic 8K CGI advertisement sequence for a futuristic luxury electric concept sports car, styled like a high-end commercial with a sleek, powerful, and sophisticated mood.",
    seconds: 10,
    pacing: "auto",
    audioMode: "cinematic_score",
    author: "Iqra Saifi",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2097837462512951458.mp4",
    tags: ["汽车广告", "工业美学", "金属反光"],
  },
  {
    id: "x_2132120890728931551",
    category: "commercial",
    titleZh: "微距 3D 炽热玻璃吹制工艺",
    titleEn: "Macro 3D Glass Blowing Process",
    summaryZh: "炽热熔融玻璃在微距镜头下被缓缓吹制成型，通透折射与暖红炉光交织",
    summaryEn:
      "Macro cinematic capture of molten glowing glass blown into sculptural form.",
    promptZh:
      "A macro 3D animation showing the steps of glassblowing, from molten glass on a steel pipe being blown into a spherical bubble, turning into a vase shape, cooling down, and resting on a glowing surface, set against a vibrant solid blue background with minimalist typography and UI elements, studio lighting, smooth cinematic camera movement.",
    promptEn:
      "A macro 3D animation showing the steps of glassblowing, from molten glass on a steel pipe being blown into a spherical bubble, turning into a vase shape, cooling down, and resting on a glowing surface, set against a vibrant solid blue background with minimalist typography and UI elements, studio lighting, smooth cinematic camera movement.",
    seconds: 10,
    pacing: "single_take",
    audioMode: "ambient_only",
    author: "Gancho ILIEV",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2132120890728931551.mp4",
    tags: ["微距工艺", "材质光影", "3D质感"],
  },
  {
    id: "x_2131330889179386099",
    category: "commercial",
    titleZh: "森林赛道 · 绿黑超跑动态漂移",
    titleEn: "Forest Racetrack Sports Car Drift",
    summaryZh: "绿荫赛道上高性能超跑凌厉甩尾漂移，动感航拍与跟拍切换",
    summaryEn:
      "Green and black sports car drifting dynamically around a forested asphalt track.",
    promptZh:
      "A cinematic promotional video of a high-performance green and black race car drifting dynamically around a sleek asphalt racetrack surrounded by lush green forests, captured with sweeping, fast-paced camera movements that follow the car's every turn, sharp cinematic lighting highlighting the sleek body and glowing yellow headlights, capturing the raw energy of high-speed racing.",
    promptEn:
      "A cinematic promotional video of a high-performance green and black race car drifting dynamically around a sleek asphalt racetrack surrounded by lush green forests, captured with sweeping, fast-paced camera movements that follow the car's every turn, sharp cinematic lighting highlighting the sleek body and glowing yellow headlights, capturing the raw energy of high-speed racing.",
    seconds: 10,
    pacing: "fast_cuts",
    audioMode: "ambient_only",
    author: "Audrey Hill",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2131330889179386099.mp4",
    tags: ["汽车宣传", "漂移", "动感跟拍"],
  },
  {
    id: "x_2131793202298630486",
    category: "motion_graphics",
    titleZh: "现代 SaaS 产品发布动态图形片",
    titleEn: "Modern SaaS Promo Motion Graphics",
    summaryZh:
      "深色科技背景 + 立体悬浮产品界面 + 利落动态字体排版的 SaaS 发布视频",
    summaryEn:
      "Clean dark-mode SaaS launch promo with sleek kinetic typography and floating 3D UI.",
    promptZh:
      "A clean, modern SaaS promotional video featuring animated text overlays, glowing abstract 3D graphics, high-tech dark background with subtle particle effects, sleek typography animations, and minimalist product demonstration screens.",
    promptEn:
      "A clean, modern SaaS promotional video featuring animated text overlays, glowing abstract 3D graphics, high-tech dark background with subtle particle effects, sleek typography animations, and minimalist product demonstration screens.",
    seconds: 10,
    pacing: "fast_cuts",
    audioMode: "cinematic_score",
    author: "Creaa",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2131793202298630486.mp4",
    tags: ["SaaS发布", "产品演示", "动态排版"],
  },
  {
    id: "x_2131176054693961987",
    category: "motion_graphics",
    titleZh: "AI 模型榜单动态条形图竞赛",
    titleEn: "Animated Bar Chart Model Ranking Race",
    summaryZh: "极简数据可视化动态横向柱状图竞赛，数字实时跳动与平滑超车排序",
    summaryEn:
      "Sleek animated bar-chart race showing dynamic leaderboard score updates and rank shifts.",
    promptZh:
      "A dynamic animated bar chart race UI displaying AI video model rankings, with colorful horizontal progress bars shifting and reordering dynamically, accompanied by floating numerical scores and a sleek minimalist interface.",
    promptEn:
      "A dynamic animated bar chart race UI displaying AI video model rankings, with colorful horizontal progress bars shifting and reordering dynamically, accompanied by floating numerical scores and a sleek minimalist interface.",
    seconds: 10,
    pacing: "auto",
    audioMode: "ambient_only",
    author: "Artificial Analysis",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2131176054693961987.mp4",
    tags: ["数据动效", "榜单视频", "汇报演示"],
  },
  {
    id: "x_2131207730828386581",
    category: "stylized",
    titleZh: "日系热血动漫 · 古寺废墟棍棒对决",
    titleEn: "Anime Temple Staff Combat",
    summaryZh: "古寺残垣前少年挥棍与白发女战士高速交锋，爆炸光效与凌厉运镜",
    summaryEn:
      "High-energy anime combat between a staff-wielding boy and white-haired warrior at temple ruins.",
    promptZh:
      "A dynamic anime-style action scene featuring a young boy with a wooden staff fighting a powerful white-haired warrior woman in front of an ancient ruined temple, energetic close-ups and wide combat shots with dramatic camera movements, vibrant colors, explosive magic effects, and intense expressions.",
    promptEn:
      "A dynamic anime-style action scene featuring a young boy with a wooden staff fighting a powerful white-haired warrior woman in front of an ancient ruined temple, energetic close-ups and wide combat shots with dramatic camera movements, vibrant colors, explosive magic effects, and intense expressions.",
    seconds: 10,
    pacing: "fast_cuts",
    audioMode: "cinematic_score",
    author: "Yumaeriel",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2131207730828386581.mp4",
    tags: ["日系动漫", "打斗分镜", "特效光影"],
  },
  {
    id: "x_2133372940922372585",
    category: "stylized",
    titleZh: "皮克斯 3D 风格 · 暖光播客演播室",
    titleEn: "Pixar-Style 3D Podcast Studio",
    summaryZh:
      "温馨木质播客演播室里两位 3D 动画主播生动对谈，表情与手势自然丰富",
    summaryEn:
      "Warm Pixar-style 3D animated podcast co-hosts conversing expressively at a wooden desk.",
    promptZh:
      "A 3D animated scene in the style of Pixar, featuring a man with a beard and a woman with curly hair acting as podcast hosts, seated at a rustic wooden desk with microphones, books, and lamps in a cozy, warm-lit studio. They are conversing animatedly, with the woman gesturing using her hand while the man speaks, maintaining lively expressions and natural movements.",
    promptEn:
      "A 3D animated scene in the style of Pixar, featuring a man with a beard and a woman with curly hair acting as podcast hosts, seated at a rustic wooden desk with microphones, books, and lamps in a cozy, warm-lit studio. They are conversing animatedly, with the woman gesturing using her hand while the man speaks, maintaining lively expressions and natural movements.",
    seconds: 10,
    pacing: "auto",
    audioMode: "dialogue",
    author: "Irfan khan",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2133372940922372585.mp4",
    tags: ["3D动画", "播客视觉", "人物对白"],
  },
  {
    id: "x_2133278198888910889",
    category: "stylized",
    titleZh: "雨后鹅卵石街 · 黄雨衣女孩与王冠青蛙",
    titleEn: "Yellow Raincoat Girl & Magical Frog",
    summaryZh:
      "雨后反光石板路旁，黄雨衣小女孩蹲在水坑边与戴金冠披风青蛙奇妙互动",
    summaryEn:
      "Whimsical cinematic scene of a girl in a yellow raincoat meeting a tiny crowned frog by a puddle.",
    promptZh:
      "A cinematic, slightly low-angle medium shot of a cute little girl wearing a bright yellow raincoat and red rainboots, squatting beside a puddle on a wet cobblestone street. She is playfully holding a small yellow rubber duck and smiling down at a magical frog wearing a tiny golden crown and a red cape sitting on a rock in the puddle. The scene is lit with soft, overcast daylight, creating realistic reflections in the water. Gentle camera movement captures the whimsical interaction.",
    promptEn:
      "A cinematic, slightly low-angle medium shot of a cute little girl wearing a bright yellow raincoat and red rainboots, squatting beside a puddle on a wet cobblestone street. She is playfully holding a small yellow rubber duck and smiling down at a magical frog wearing a tiny golden crown and a red cape sitting on a rock in the puddle. The scene is lit with soft, overcast daylight, creating realistic reflections in the water. Gentle camera movement captures the whimsical interaction.",
    seconds: 10,
    pacing: "single_take",
    audioMode: "ambient_only",
    author: "Aliso Coast Studio (ACS)",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2133278198888910889.mp4",
    tags: ["童话电影", "雨后光影", "治愈系"],
  },
  {
    id: "x_2132159847210643813",
    category: "stylized",
    titleZh: "赛博朋克定格黏土动画 · 深夜敲代码",
    titleEn: "Cyberpunk Claymation Coding Scene",
    summaryZh:
      "手工黏土质感角色在赛博风微型电脑前专注打字，机箱风扇与微光细腻跳动",
    summaryEn:
      "Tactile cyberpunk stop-motion claymation character typing beside glowing mini computer fans.",
    promptZh:
      "A stop-motion claymation style scene of a hooded character typing rapidly on a keyboard in front of a glowing desktop computer, with vibrant cyberpunk neon lights and rain visible through the window in the background, cinematic medium shot with a static camera capturing subtle character and computer fan movements.",
    promptEn:
      "A stop-motion claymation style scene of a hooded character typing rapidly on a keyboard in front of a glowing desktop computer, with vibrant cyberpunk neon lights and rain visible through the window in the background, cinematic medium shot with a static camera capturing subtle character and computer fan movements.",
    seconds: 8,
    pacing: "single_take",
    audioMode: "ambient_only",
    author: "Chris",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2132159847210643813.mp4",
    tags: ["定格黏土", "手作质感", "极客风"],
  },
  {
    id: "x_2130611617515634760",
    category: "drama",
    titleZh: "电影感深夜走廊 · 情感告别正反打",
    titleEn: "Emotional Hallway Farewell Shot-Reverse-Shot",
    summaryZh: "暖光夜晚走廊中提行李箱男子与含泪女子的柔焦过肩正反打电影镜头",
    summaryEn:
      "Tender nighttime hallway farewell using soft-focus over-the-shoulder shot-reverse-shot framing.",
    promptZh:
      "A close-up cinematic shot of an emotional man and woman standing in a warmly lit hallway at night. The man in a grey sweater holds a suitcase, looking sadly at the tearful woman in a cream cardigan. The camera alternates between soft-focus over-the-shoulder angles, capturing deep emotional expressions and tender close-ups. Soft ambient lighting from lamps and warm home interiors casts gentle shadows, enhancing the poignant mood.",
    promptEn:
      "A close-up cinematic shot of an emotional man and woman standing in a warmly lit hallway at night. The man in a grey sweater holds a suitcase, looking sadly at the tearful woman in a cream cardigan. The camera alternates between soft-focus over-the-shoulder angles, capturing deep emotional expressions and tender close-ups. Soft ambient lighting from lamps and warm home interiors casts gentle shadows, enhancing the poignant mood.",
    seconds: 10,
    pacing: "auto",
    audioMode: "dialogue",
    author: "Ima Studio",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2130611617515634760.mp4",
    tags: ["电影剧情", "正反打", "情绪特写"],
  },
  {
    id: "x_2130664549049110648",
    category: "drama",
    titleZh: "古装东方宫廷 · 电影级历史对谈",
    titleEn: "Cinematic Ancient Chinese Palace Scene",
    summaryZh:
      "宏阔庄严的中国古代宫廷内景与电影级柔光构图，呈现克制深沉的人物交锋",
    summaryEn:
      "Cinematic historical Chinese palace interior with rich costumes and dramatic dialogue staging.",
    promptZh:
      "A cinematic shot of ancient Chinese royalty and officials in a grand hall, with the emperor seated on an ornate throne surrounded by advisors, a general, and an empress. The scene is illuminated by numerous candles, casting a warm, dramatic glow over the intricate costumes and wooden architecture. The camera remains static, capturing the serious and solemn expressions of the characters as they converse.",
    promptEn:
      "A cinematic shot of ancient Chinese royalty and officials in a grand hall, with the emperor seated on an ornate throne surrounded by advisors, a general, and an empress. The scene is illuminated by numerous candles, casting a warm, dramatic glow over the intricate costumes and wooden architecture. The camera remains static, capturing the serious and solemn expressions of the characters as they converse.",
    seconds: 10,
    pacing: "auto",
    audioMode: "dialogue",
    author: "PixelAIGC",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2130664549049110648.mp4",
    tags: ["古装影视", "中式美学", "人物群像"],
  },
  {
    id: "x_2131362613669810607",
    category: "drama",
    titleZh: "黄金时刻微距 · 虎斑猫轻嗅仙人掌花",
    titleEn: "Tabby Cat Sniffing Cactus Flower at Sunset",
    summaryZh:
      "温暖落日逆光勾勒猫咪绒毛轮廓，柔焦背景中好奇轻嗅红花的治愈自然特写",
    summaryEn:
      "Golden-hour close-up of a curious tabby cat gently sniffing a blooming red cactus flower.",
    promptZh:
      "A cinematic close-up shot of a curious tabby cat gently sniffing a blooming red cactus flower during a warm sunset, golden hour lighting highlighting the cat's fur, soft focus background, subtle camera drift",
    promptEn:
      "A cinematic close-up shot of a curious tabby cat gently sniffing a blooming red cactus flower during a warm sunset, golden hour lighting highlighting the cat's fur, soft focus background, subtle camera drift",
    seconds: 8,
    pacing: "single_take",
    audioMode: "ambient_only",
    author: "Simon Meng",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2131362613669810607.mp4",
    tags: ["自然纪录", "黄金时刻", "动物特写"],
  },
  {
    id: "x_2132726424390062576",
    category: "drama",
    titleZh: "现代办公室 · 浅景深主讲人口播特写",
    titleEn: "Office Speaker Close-Up Presentation",
    summaryZh:
      "柔和自然光与浅景深虚化下的办公室主讲人口播近景，适合科技/企业汇报开场",
    summaryEn:
      "Shallow depth-of-field close-up of a confident speaker presenting in a softly lit modern office.",
    promptZh:
      "A close-up shot of a young woman with dark hair and warm brown eyes, speaking passionately in an office setting with a neutral-toned wall in the background, her lips moving as she articulates her words with expressive gestures, cinematic style with soft lighting and shallow depth of field.",
    promptEn:
      "A close-up shot of a young woman with dark hair and warm brown eyes, speaking passionately in an office setting with a neutral-toned wall in the background, her lips moving as she articulates her words with expressive gestures, cinematic style with soft lighting and shallow depth of field.",
    seconds: 8,
    pacing: "single_take",
    audioMode: "dialogue",
    author: "JayDub",
    videoUrl:
      "https://static.atlascloud.ai/prompt/minimax-h3/x_2132726424390062576.mp4",
    tags: ["商业口播", "企业汇报", "自然打光"],
  },
  {
    id: "octos_starter_starship",
    category: "scifi",
    titleZh: "黎明星舰发射 · 35mm 震撼仰拍",
    titleEn: "Starship Launch at Dawn",
    summaryZh:
      "巨型不锈钢星舰点燃全部猛禽发动机，橘红尾焰冲上深蓝黎明夜空，低频火箭轰鸣实拍质感",
    summaryEn:
      "Giant stainless-steel Starship igniting 33 Raptor engines on a coastal launchpad at dawn with thunderous roar.",
    promptZh:
      "黎明时分海岸发射台上，巨型不锈钢星舰点燃全部猛禽发动机，炽热橘红尾焰与翻涌白烟冲上深蓝天空，镜头仰拍缓慢推进，伴随震撼的低频火箭轰鸣与气流呼啸声，电影级 35mm 实拍质感。",
    promptEn:
      "A giant stainless-steel Starship rocket ignites 33 Raptor engines on a coastal launchpad at dawn, billowing orange flames and glowing steam clouds rising into a deep blue sky, thunderous low-frequency rocket roar and crackling shockwaves, cinematic 35mm tracking shot.",
    seconds: 8,
    pacing: "single_take",
    audioMode: "ambient_only",
    author: "OctoSpace",
    tags: ["经典示例", "星舰", "实拍质感"],
  },
  {
    id: "octos_starter_ocean_sunset",
    category: "cinema",
    titleZh: "落日海岸 · 火山岩沙滩金色海浪",
    titleEn: "Ocean Sunset on Volcanic Beach",
    summaryZh:
      "金色夕阳与薄雾海风轻拂黑色火山岩沙滩，宁静电影广角与柔和海浪海鸥声",
    summaryEn:
      "Golden sunset light over rolling ocean waves along a dark volcanic beach with soft surf and sea mist.",
    promptZh:
      "金色夕阳洒在缓慢涌动的海浪与黑色火山岩沙滩上，轻柔海风卷起薄雾，柔和海浪拍岸声与远处海鸥鸣叫，宁静电影广角镜头。",
    promptEn:
      "Golden sunset light reflecting across slow rolling ocean waves along a dark volcanic beach, gentle wind sweeping sea mist through the warm air, soft ambient surf and distant seagulls, serene cinematic wide shot.",
    seconds: 8,
    pacing: "single_take",
    audioMode: "ambient_only",
    author: "OctoSpace",
    tags: ["经典示例", "自然风光", "黄金时刻"],
  },
  {
    id: "octos_starter_cyberpunk_rain",
    category: "scifi",
    titleZh: "雨夜赛博街景 · 霓虹全息小巷",
    titleEn: "Cyberpunk Rain Neon Alleyway",
    summaryZh:
      "未来东亚都市雨夜全息招牌倒映积水，手持变形宽银幕穿行路边摊与细雨环境音",
    summaryEn:
      "Rain-slicked neon alleyway in a futuristic East Asian city with shimmering holographic reflections and handheld anamorphic lens.",
    promptZh:
      "未来东亚都市的雨夜霓虹小巷，全息招牌倒映在积水中，行人撑伞走过热气腾腾的路边摊，细密雨声与低沉城市环境音交织，变形宽银幕手持镜头。",
    promptEn:
      "Rain-slicked neon alleyway in a futuristic East Asian metropolis at night, holographic kanji reflections shimmering in puddles as a lone figure walks past steaming street stalls, steady rain and distant synth hum, handheld anamorphic lens.",
    seconds: 8,
    pacing: "single_take",
    audioMode: "ambient_only",
    author: "OctoSpace",
    tags: ["经典示例", "赛博朋克", "雨夜霓虹"],
  },
  {
    id: "octos_starter_bamboo_rain",
    category: "drama",
    titleZh: "竹林细雨 · 晨雾慢动作自然纪录",
    titleEn: "Bamboo Forest Morning Rain",
    summaryZh:
      "春雨初歇翠绿竹林晨雾缭绕，晶莹水珠从竹叶慢动作滑落，清脆鸟鸣与微风沙沙声",
    summaryEn:
      "Morning mist drifting through an emerald bamboo forest after rain with slow-motion droplets and birdsong.",
    promptZh:
      "春雨初歇的翠绿竹林间晨雾缭绕，晶莹水珠从竹叶缓缓滑落，清脆鸟鸣与微风拂过竹林的沙沙声，自然纪录片慢动作镜头。",
    promptEn:
      "Morning mist drifting through a lush emerald bamboo forest after gentle spring rain, glistening water droplets falling from leaves in slow motion, crisp birdsong and soft rustling bamboo leaves, natural documentary cinematography.",
    seconds: 8,
    pacing: "single_take",
    audioMode: "ambient_only",
    author: "OctoSpace",
    tags: ["经典示例", "东方美学", "自然纪录"],
  },
];
