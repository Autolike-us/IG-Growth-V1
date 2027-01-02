# Chrome Web Store pack: Aurora Studio for Instagram

Build: `npm run package:store`, then `node store/make-assets.cjs`. Test: `npm run test:store`.
The store build differs from the website build: no `tabs` permission, its own name and summary, no .md files. It does everything the website build does.

## Store listing
- **Name** (from the package): Aurora Studio for Instagram
- **Summary** (from the package): Preview, approve, then run your own likes, comments, follows and unfollows on Instagram. Live tasks need an Aurora key.
- **Category:** Productivity, "Tools" if asked. **Language:** English
- **Homepage:** https://getaurorastudios.com/products/instagram/  **Support:** https://getaurorastudios.com/support/

```
Aurora Studio for Instagram helps you run your own Instagram activity from one place: likes, comments, follows and unfollows. It works in its own window with the Instagram account you are signed in to, at the pace you set, so you can go on using your other tabs.

PREVIEW FIRST
• Every task can start as a preview: Aurora looks for the posts or accounts you named and shows you the list. Nothing is sent
• Untick what you do not want, then approve the rest
• A live task shows what it will do and asks you to confirm before it starts
• Pause, resume or stop at any time

WHAT IT DOES WHEN YOU START A TASK
• Likes posts from profiles, hashtags, locations, your home feed or links you paste
• Posts the exact comment text you wrote
• Follows accounts on your own list, or accounts you choose from followers, commenters or likers
• Unfollows only the accounts on your own list

HELP WITH YOUR OWN ACCOUNT
• Unfollow helper: shows who does not follow you back. You tick the names
• Reply helper: reads the comments on your posts and suggests answers. You copy, paste and send them yourself
• My posts: shows which of your posts got the most likes and comments
• Filters: skip private accounts, accounts without a photo or posts, very large accounts and old posts
• Export your results and history to CSV

LIMITS THAT PROTECT YOU
• A daily limit and a slow start for new users
• A "Never touch" list for accounts to leave alone
• Aurora stops when Instagram shows a warning, a captcha or a security check. It does not solve or bypass them

PRIVACY
• Tasks, comments, history and results stay in your browser
• Your license key and a random install ID are sent to getaurorastudios.com to check your license
• Aurora never asks for or reads your Instagram password

PRICE
Preview is free and needs no key. Live tasks need an Aurora key from getaurorastudios.com: a 3-day free trial without a card, then a paid subscription.

PLEASE READ BEFORE YOU USE IT
Instagram restricts automated activity and its rules may not allow it. Instagram can limit or suspend an account that uses a tool like this, and no setting makes it completely safe. Keep the numbers low, do not send spam, and follow Instagram's rules and the law.

Instagram must be set to English or Spanish.

Aurora Studio is an independent product. It is not affiliated with, endorsed by or sponsored by Instagram or Meta. Instagram is a trademark of Meta Platforms, Inc.
```

## Pictures (`store/assets/`)
icon-128, screenshot-1 to screenshot-5 (1280x800), promo-small-440x280, promo-marquee-1400x560

## Privacy
**Single purpose:** Help the user preview, approve and run their own activity on instagram.com (likes, comments, follows and unfollows) and review the results of their own account, from one dashboard.

- **storage:** Saves the user's settings, saved tasks, the current task's progress, activity history and license key in the browser.
- **unlimitedStorage:** The activity history, follower lists and post reports are kept only on the user's computer and can grow past the default 10 MB. Without it, old history would be lost or saving would fail.
- **alarms:** Waits between the steps of a task the user started (for example 60 seconds between two likes), also when Chrome puts the service worker to sleep.
- **notifications:** Tells the user when their task has finished, or has stopped and needs them, for example because Instagram shows a security check. No advertising.
- **scripting:** Loads the extension's own packaged files into the Instagram page Aurora is working in, when its script is not there yet, for example because the extension was updated while that page was open. No outside code is loaded.
- **Host permissions (instagram.com and getaurorastudios.com):** www.instagram.com: reads the posts, accounts and buttons on the page for the task the user started, and carries out the actions they confirmed. getaurorastudios.com: checks the license key. No other site is accessed.

**Remote code:** No. All code is inside the package. The extension only receives data (the license status) from getaurorastudios.com and never runs it as code.

**Data usage, tick:** Authentication information (license key); Website content (reads Instagram pages for the task). Leave the rest unticked.
**Certify** all three statements. **Privacy policy:** https://getaurorastudios.com/legal/privacy/

## Distribution
Free of charge (the paid plan is sold on the website; if the form asks about in-app purchases, answer yes), Public, all regions.

## Test instructions
```
Preview needs no key. Use any signed-in Instagram account in English.
1. Click the icon, open the studio.
2. Action "Like posts", Find targets from "Your home feed", keep "Preview only" ticked, press "Start preview". The posts found are listed. Nothing is sent.
Live:
3. Paste this key in the License box, press Activate: KEY
4. In the list, leave one post ticked and press the "Do these for real" button twice. One post is liked.
Video: VIDEO-LINK
```
Reviewer key: upload `aurora-site/hostgator/tools/master-key-ONE-TIME.php` to `public_html/api/`, open `https://getaurorastudios.com/api/master-key-ONE-TIME.php?go=1&note=chrome-reviewer&days=60&products=instagram`. The code is shown once and the script deletes itself.

## YouTube (promo video)
**Title:** Aurora Studio for Instagram: Preview, Approve, Then Run
```
Run your own Instagram activity from one place: likes, comments, follows and unfollows. Aurora shows you the list first. You approve it. Then it runs.

✔ Preview is free and sends nothing
✔ See who does not follow you back
✔ Suggested answers to comments on your posts
✔ See which of your posts work best
✔ Daily limit, slow start and a "Never touch" list

Live tasks: 3-day free trial, no card needed. Then a paid subscription.
👉 https://getaurorastudios.com/products/instagram/

Need help? https://getaurorastudios.com/support/

Screens show sample data. Aurora Studio is an independent product and is not affiliated with, endorsed by or sponsored by Instagram or Meta. Instagram restricts automated activity and may limit or suspend accounts. Use it with care and follow Instagram's rules.
```
**Tags:** Aurora Studio, Instagram tools, Instagram likes, who does not follow me back, Chrome extension, small business marketing, social media tools
