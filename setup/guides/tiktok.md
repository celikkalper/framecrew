# TikTok

For the social media strategist, copywriter, post designer and quality checker. Read `setup/guides/instagram.md` too: `post.json`, the layouts and "A carousel that is read to the end" are the same here. This file says what is different. Facts were checked in December 2026; TikTok changes them often, so look them up again when one decides something.

## What is different

- **Video first.** A profile on TikTok lives on vertical videos; photo posts are the second format. Plan clearly more videos than photo posts.
- **People search here.** The words somebody would type belong on the first slide, in the title and in the caption, as a normal sentence.
- **AI label.** TikTok requires a label on AI-made pictures, videos and voices that look or sound real, and may restrict or remove a post without one. Drawn or clearly unreal pictures do not need it. TikTok may also add a label by itself.
- No text or watermark of another app in the picture: use the office's own file in `output/`, never a download from Instagram or YouTube. A slide never says "link in bio" or "swipe up", which mean something else or nothing here.
- **Sound.** A photo post plays with a sound. The user picks it in the app when posting; suggest a mood in `publish.md`, never a certain commercial song. An account used for a business may use only TikTok's commercial library.

## Formats

| Format | Size | Good for |
| --- | --- | --- |
| Video | 1080 x 1920 | being found; one moment, one idea ("New short") |
| Photo post (`carousel`) | 1080 x 1920, 2 to 35 pictures; 5 to 10 are usually enough | explaining, lists, before and after |
| Single picture (`image`) | 1080 x 1920 | one strong fact |

No stories are drawn for TikTok. Limits the office checks: the title of a photo post (`headline`) 90 characters, the caption 4,000, at most 5 hashtags.

The office knows a TikTok post by its folder (`tiktok/posts/<post>/`, `videos/<video>/tiktok/<post>/`) and draws it 1080 x 1920, whatever `size` says. TikTok's own buttons lie over the right side and its caption over the bottom; the drawing keeps the writing clear of both. Keep what matters in a picture (`focus`) out of these edges too. The cover of a video is `"format": "reel-cover"` in the video's `covers/` folder.

A post for Instagram is not simply copied: draw it again from the same `text.md` in the TikTok folder, with a first slide and a caption of its own.

## publish.json

`{"title": "short name for the calendar", "platform": "tiktok", "format": "carousel", "headline": "the title people read above the caption", "caption": "...", "hashtags": ["..."], "aiLabel": false, "thumbnail": "output/01.jpg"}`

## Posting

The office never posts to TikTok. With a connection that allows it (`docs/tiktok-setup.md`) a finished **video** goes to the user's TikTok inbox as a draft (`npm run tiktok -- queue|send`, only by the main session and after the approval); the user opens it there, pastes the caption and posts. TikTok takes no caption, cover or label from a program, so `publish.json` needs a `caption` that can be pasted as it stands, and `aiLabel`. Photo posts, and videos without a connection, are posted by hand: bring `output/01.jpg`, `02.jpg`... or the finished video to the phone, TikTok app, +, choose the pictures in order, switch to the photo view if TikTok turned them into a video, choose a sound, paste title and caption from `publish.md`, and switch on the label for AI-made content under the further options when `aiLabel` is true. Afterwards `npm run videos -- posted "<post folder>" --url <link>`.
