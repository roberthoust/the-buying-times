# ✅ The Buying Times Admin To-Do List

## 🧭 Overview: Review Publishing Workflow

1. Admin clicks “Create New Review”
2. Fills out `ReviewForm.jsx`
3. Submits → saves as draft (`status: "draft"`)
4. Redirects to `AdminDashboard`
5. Admin previews the draft review
6. Admin edits or finalizes
7. Admin clicks “Publish” to make it live

---

## 📁 AdminDashboard.jsx

- [ ] Load and manage `reviews.json` in state
- [ ] Display all reviews grouped by status (Published / Draft)
- [ ] Show each review’s:
  - Title
  - Category / Subcategory
  - Rating
  - Status badge (🟢 Published / 🟡 Draft)
  - Actions: `Edit`, `Preview`, `Publish/Unpublish`
- [ ] Create New Review button → opens `ReviewForm.jsx`
- [ ] Implement status toggling with JSON save

---

## 📁 ReviewForm.jsx

- [ ] Accept props: `mode: 'create' | 'edit'`, `existingReview` (optional)
- [ ] Input fields:
  - Title → auto-generates `id`
  - Category / Subcategory
  - Rating
  - Pros / Cons
  - Affiliate Link
  - Cover image
  - Dynamic paragraph blocks (text + optional image)
- [ ] On submit:
  - Save review with `status: 'draft'`
  - Save images to `/public/images/reviews/{id}/`
  - Redirect to `AdminDashboard`

---

## 📁 AdminReviewPreview.jsx

- [ ] Accept review `id` or full object
- [ ] Render the review using `FullReviewPage` layout
- [ ] If status !== 'published', show alert: “This review is not published”
- [ ] “Edit” button → opens `ReviewForm` in edit mode
- [ ] “Publish” button → updates `status: 'published'` in JSON

---

## 🔧 Utilities

- [ ] `slugify.js` to convert title → ID
- [ ] Abstract JSON reading/writing logic
- [ ] Add previewMode support to `FullReview.jsx`

---

## 🛠 Stretch Goals

- [ ] Search/filter by title in dashboard
- [ ] Add delete review option (with confirmation)
- [ ] Version history or timestamps for edits
- [ ] Markdown or rich text editing