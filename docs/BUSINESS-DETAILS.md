# Business Details

Open **More → Settings → Business Details**. Business identity is visible immediately. Expand **Photos & logo** or **Contact & billing** when needed.

| Group | Fields and actions |
|---|---|
| Photos & logo | Profile photograph and business logo, with previews and remove controls when an image exists |
| Business identity | Owner name, required business name, and business subtitle or type |
| Contact & billing | Business phone, email, address, and optional GST number |

Use **Save changes** after editing the text fields. Profile photos and business logos save as soon as they are changed or removed. Save pending text edits before changing either image, since image actions reload the form.

## Implementation

| File | Responsibility |
|---|---|
| `nutrikapz/business-details.html` | Business Details entry point and stylesheet loading |
| `nutrikapz/edit-profile.html` | Alternate entry point for the shared profile editor |
| `nutrikapz/js/settings.js` | Renders the profile editor, handles image selection and removal, and saves fields |
| `nutrikapz/css/settings.css` | Card layout, field spacing, and one-column contact fields on narrow screens |
| `nutrikapz/js/database.js` | Reads and writes settings in IndexedDB |

The text fields use `owner_name`, `business_name`, `business_type`, `business_phone`, `business_email`, `business_address`, and `business_gst`. Images use `profile_photo` and `business_logo`.

## Verification checklist

1. Open the page on a phone and desktop. Check that labels and controls fit without horizontal scrolling.
2. Edit business information, save, and reload to verify persistence.
3. Try an empty business name and a malformed email to check form validation.
4. Upload and remove each image in a test profile. Reopen the page to verify the result.
5. Switch to dark mode and check text, borders, and image previews.
