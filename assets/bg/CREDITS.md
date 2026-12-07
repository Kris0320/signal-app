# 播放器背景图的来源和许可

播放器的背景可以选「纯色」（默认）、下面十一张照片，或者读者自己的图（只保存在读者的设备上，不上传，也不进仓库）。

十一张都是负责人 2026-12-04 挑选的竖图，许可为 Unsplash License、CC0 或公共领域，都可以免费使用，不需要署名；我们仍然在这里注明来源，摄影师的名字在各自的原图页面上。处理方式：从中间裁成 1:2，缩到 1170 × 2340，压缩成 JPEG。播放器里会盖一层深色，方便看清文字。

| 文件 | 名称 | 原图 | 许可 |
|---|---|---|---|
| `aurora.jpg` | 极光 | [Unsplash: Northern light at night](https://unsplash.com/photos/northern-light-at-night-cVBz9q1T_9M) | [Unsplash License](https://unsplash.com/license) |
| `milkyway.jpg` | 银河 | [Commons: Milky Way Rocky Mountain](https://commons.wikimedia.org/wiki/File:Milky_Way_Rocky_Mountain_(Unsplash).jpg)（Jeremy Thomas） | CC0 |
| `tree.jpg` | 孤树 | [Commons: Tree on a starry sky](https://commons.wikimedia.org/wiki/File:Tree_on_a_starry_sky_(Unsplash).jpg)（Brandon Morgan） | CC0 |
| `trees.jpg` | 林梢 | [Unsplash: Trees under starry sky](https://unsplash.com/photos/trees-under-starry-sky-ef0sXQtnCYU) | Unsplash License |
| `snow.jpg` | 雪林 | [Unsplash: Snow falling in a dark, snowy forest](https://unsplash.com/photos/snow-falling-in-a-dark-snowy-forest-PYliP123GM4) | Unsplash License |
| `peak.jpg` | 星峰 | [Unsplash: Brown mountain under starry sky](https://unsplash.com/photos/brown-mountain-under-starry-sky-7Ym9rpYtSdA) | Unsplash License |
| `deepblue.jpg` | 深蓝 | [Unsplash: Deep blue marbled abstract texture](https://unsplash.com/photos/deep-blue-marbled-abstract-texture-g0eRErPBoTA) | Unsplash License |
| `violet.jpg` | 紫涡 | [Unsplash: Blue and black abstract painting](https://unsplash.com/photos/blue-and-black-abstract-painting-FCDsvEozIN4) | Unsplash License |
| `leaves.jpg` | 青叶 | [Unsplash: A close up of a green marble surface](https://unsplash.com/photos/a-close-up-of-a-green-marble-surface-8tBVBmB6SAo) | Unsplash License |
| `sandstone.jpg` | 砂岩 | [Unsplash: Brown sandstone with wavy layers](https://unsplash.com/photos/brown-sandstone-with-wavy-layers-m9h_7B6RBiM) | Unsplash License |
| `leaf.jpg` | 红叶 | [Unsplash: A close up of a leaf with drops of water on it](https://unsplash.com/photos/a-close-up-of-a-leaf-with-drops-of-water-on-it-rCXKVvUtEIg) | Unsplash License |

`thumb-*.jpg` 是同一张照片的小图，用在选择面板里。

`wide/*.jpg` 是同一张原图横着裁的 16:9 版（2560 × 1440，2026-12-07 加）：iPad 横屏和电脑上播放器比高还宽，竖图会被放大三四倍、发糊，所以宽屏改用这一版；手机仍用竖图。大多从中间裁，`tree.jpg` 偏下一些，让树露出来。六张夜景（极光、银河、孤树、林梢、雪林、星峰）原图本身有高感光的颗粒，宽版做过一次降噪（OpenCV 非局部均值，强度 15，孤树 24），星星保留；银河的细密纹理大多是真实的星点，降得较轻。

选图标准：原图是竖的、足够高（裁到 1170 × 2340 不放大），暗而安静、中间没有抢眼的主体，不含人物。只用许可明确允许使用的图片（Unsplash License、公共领域、CC0、CC BY），不用 Unsplash+ 付费图，不用带水印的图，不用来源不明的网图。
