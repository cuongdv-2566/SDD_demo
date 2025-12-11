# Feature Specification: Microblog CMS

**Feature Branch**: `001-microblog-cms`  
**Created**: 2025-12-11  
**Status**: Draft  
**Input**: User description: "Xây dựng CMS nhỏ cho microblog: viết, tag, xuất bản, bình luận. Mô tả: Tác giả viết bài ngắn (draft/publish), gắn Tag, người dùng đọc & comment (moderation). Trang chủ theo timeline, trang Tag."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Authors Write and Publish Posts (Priority: P1)

Authors can create short blog posts, save them as drafts, edit drafts, and publish them when ready. This is the core content creation flow that makes the microblog functional.

**Why this priority**: Without the ability to create and publish content, there is no microblog. This is the foundation that all other features depend on.

**Independent Test**: Can be fully tested by creating a post with text content, saving it as a draft, editing it, and publishing it. Delivers value immediately as authors can start creating content that readers can access.

**Acceptance Scenarios**:

1. **Given** an authenticated author, **When** they create a new post with title and content, **Then** the post is saved as a draft with a timestamp
2. **Given** an author has a draft post, **When** they edit the content, **Then** the changes are saved and the draft timestamp is updated
3. **Given** an author has a draft post, **When** they click publish, **Then** the post becomes publicly visible with a published timestamp
4. **Given** an author has a published post, **When** they view it, **Then** they see an option to unpublish it back to draft status

---

### User Story 2 - Tag Organization System (Priority: P2)

Authors can attach multiple tags to posts for categorization. Readers can browse posts by clicking on tags. A dedicated tag page shows all available tags with post counts.

**Why this priority**: Tags provide essential organization and discoverability. While not critical for MVP, they significantly improve content navigation and are commonly expected in blogging platforms.

**Independent Test**: Can be tested independently by creating posts with tags, verifying tag display on posts, clicking tags to filter posts, and viewing the tag directory page. Delivers value as a complete content organization system.

**Acceptance Scenarios**:

1. **Given** an author is creating/editing a post, **When** they add tags (comma-separated or tag input), **Then** the tags are associated with the post
2. **Given** a published post has tags, **When** a reader views the post, **Then** they see clickable tag labels
3. **Given** a reader clicks on a tag, **When** the tag page loads, **Then** they see all published posts with that tag in reverse chronological order
4. **Given** a reader visits the tags directory page, **When** it loads, **Then** they see all tags sorted by post count (descending) with the number of posts for each tag

---

### User Story 3 - Reader Comments with Moderation (Priority: P3)

Readers can leave comments on published posts. Comments require moderation approval before appearing publicly. Authors can approve or reject comments on their posts.

**Why this priority**: Comments add engagement and community interaction but are not essential for content publishing and consumption. Can be added after the core blogging functionality is stable.

**Independent Test**: Can be tested independently by submitting comments as a reader, verifying moderation queue for authors, approving/rejecting comments, and viewing approved comments on posts. Delivers value as a complete engagement feature.

**Acceptance Scenarios**:

1. **Given** a reader views a published post, **When** they submit a comment with their name and comment text, **Then** the comment is saved in pending status
2. **Given** an author views their post with pending comments, **When** they access the moderation interface, **Then** they see all pending comments with approve/reject options
3. **Given** an author approves a comment, **When** readers view the post, **Then** the approved comment appears below the post with commenter name and timestamp
4. **Given** an author rejects a comment, **When** they check the moderation queue, **Then** the rejected comment is removed and not displayed publicly

---

### User Story 4 - Timeline Homepage (Priority: P1)

The homepage displays all published posts in reverse chronological order (newest first) with pagination. Each post shows title, excerpt, author, publication date, and tags.

**Why this priority**: Essential for readers to discover and access content. This is the primary entry point for the microblog and must work for MVP.

**Independent Test**: Can be tested by viewing the homepage, verifying posts appear in correct order, checking pagination works, and ensuring post previews display correctly. Delivers value as the main content discovery mechanism.

**Acceptance Scenarios**:

1. **Given** multiple published posts exist, **When** a visitor accesses the homepage, **Then** they see posts ordered by publication date (newest first)
2. **Given** more than 10 posts exist, **When** a visitor scrolls or clicks next page, **Then** they see the next set of 10 posts
3. **Given** a visitor views a post preview on the homepage, **When** displayed, **Then** they see the title, first 150 characters of content, author name, publication date, and all tags
4. **Given** a visitor clicks on a post title or "read more", **When** clicked, **Then** they navigate to the full post view page

---

### Edge Cases

- What happens when an author tries to publish a post without a title or content? (System should validate and show error message)
- How does the system handle duplicate tag names with different cases? (Normalize to lowercase for consistency)
- What happens when a user tries to submit an empty comment? (System should validate and reject)
- How does pagination behave when there are exactly N posts (page boundary)? (Should not show empty pages or broken navigation)
- What happens when an author deletes a post that has pending comments? (Comments should be deleted with the post)
- How does the tag page handle tags with no published posts? (Should not display or show "0 posts")

## Requirements *(mandatory)*

### Functional Requirements

#### Content Creation & Management
- **FR-001**: System MUST allow authenticated authors to create new posts with title and text content
- **FR-002**: System MUST save posts in draft status by default with creation timestamp
- **FR-003**: Authors MUST be able to edit their draft posts with content changes saved immediately
- **FR-004**: Authors MUST be able to publish draft posts, changing status from draft to published with publication timestamp
- **FR-005**: Authors MUST be able to unpublish posts, reverting them back to draft status
- **FR-006**: System MUST implement soft delete for posts - when authors delete a post, it is hidden from public view but remains recoverable by administrators

#### Tag Management
- **FR-007**: Authors MUST be able to add multiple tags to posts during creation or editing
- **FR-008**: System MUST normalize tag names (lowercase, trim whitespace) to prevent duplicates
- **FR-009**: System MUST display tags on published posts as clickable links
- **FR-010**: System MUST provide a tag directory page listing all tags with post counts
- **FR-011**: System MUST provide a tag view page showing all published posts filtered by selected tag

#### Comment System
- **FR-012**: Readers MUST be able to submit comments on published posts with name and comment text
- **FR-013**: System MUST save all submitted comments in pending moderation status
- **FR-014**: Authors MUST be able to view pending comments on their posts
- **FR-015**: Authors MUST be able to approve or reject pending comments
- **FR-016**: System MUST display only approved comments publicly on posts
- **FR-017**: System MUST display comments in chronological order (oldest first) under posts

#### Display & Navigation
- **FR-018**: System MUST display homepage with all published posts in reverse chronological order
- **FR-019**: System MUST paginate homepage when posts exceed one page
- **FR-020**: System MUST display post previews on homepage including: title, excerpt (first 150 characters), author, publication date, tags
- **FR-021**: System MUST provide individual post view pages with full content, metadata, tags, and approved comments
- **FR-022**: System MUST maintain consistent navigation between homepage, tag pages, and post pages

#### Authentication & Authorization
- **FR-023**: System MUST authenticate users as either authors or readers
- **FR-024**: System MUST restrict post creation, editing, and publishing to authenticated authors only
- **FR-025**: System MUST allow comment moderation only by the author who created the post - authors can only moderate comments on their own posts
- **FR-026**: System MUST allow readers to view published posts and submit comments without authentication

### Key Entities

- **Post**: Represents a blog post with title, content, author, status (draft/published), creation timestamp, publication timestamp, and associated tags
- **Tag**: Represents a category label that can be attached to multiple posts, with a normalized name
- **Comment**: Represents reader feedback on a post with commenter name, comment text, submission timestamp, moderation status (pending/approved/rejected), and relationship to parent post
- **Author**: Represents an authenticated user who can create, edit, and publish posts, and moderate comments on their posts
- **Reader**: Represents any visitor who can view published posts and submit comments

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Authors can create and publish a post in under 2 minutes from login to publication
- **SC-002**: Homepage loads and displays 10 posts with full metadata in under 2 seconds
- **SC-003**: Tag filtering shows results instantly (under 1 second) when clicking on any tag
- **SC-004**: Comment submission provides immediate feedback (success/error message within 1 second)
- **SC-005**: 95% of first-time authors successfully publish their first post without assistance
- **SC-006**: Readers can navigate from homepage to post to related posts via tags in under 3 clicks
- **SC-007**: Authors can moderate (approve/reject) 10 comments in under 1 minute
- **SC-008**: Zero broken links or navigation errors during normal user flows

## Assumptions

1. Authors are pre-authenticated - this spec focuses on CMS functionality, not authentication implementation
2. Posts are text-only (no images, videos, or rich media embeds)
3. Tag creation is implicit - tags are created when first used on a post
4. No nested comments or comment replies - flat comment structure only
5. Single-level moderation - comments are either approved or rejected, no "spam" or other statuses
6. No post versioning - edits overwrite previous content without history
7. No SEO optimization requirements (meta descriptions, slugs, etc.) specified
8. No social sharing features specified
9. Standard web application performance expectations apply (2-second page loads)
10. Pagination set to 10 posts per page for mobile-friendly display and faster page loads
11. Soft delete policy protects data integrity while giving authors delete control
12. Decentralized comment moderation ensures clear ownership - each author manages their own post's comments
