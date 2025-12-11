# 📝 Microblog CMS - Modern Content Management System

A full-featured microblog CMS built with Next.js 16, React 19, and Supabase PostgreSQL 17. Features posts, tags, comments, moderation, and a comprehensive security model with Row Level Security (RLS).

## ✨ Features

### Core CMS Functionality
- **📄 Post Management**: Create, edit, delete, publish/unpublish posts with rich content
- **🏷️ Tag System**: Many-to-many tag relationships with auto-normalization and deduplication
- **💬 Comments**: Public comment submission with author moderation workflow
- **🔐 Moderation Queue**: Approve/reject comments on your posts with real-time pending count
- **📑 Pagination**: Clean navigation through post archives (10 posts per page)
- **🎯 Tag Filtering**: Browse posts by tag with dedicated tag pages
- **✍️ Draft System**: Save drafts and publish when ready
- **🗑️ Soft Delete**: Recoverable post deletion with timestamp tracking

### User Experience
- **⚡ Real-time Updates**: Instant UI updates after mutations via Next.js revalidation
- **📱 Responsive Design**: Mobile-first TailwindCSS 4 styling
- **🎨 Loading States**: Visual feedback on all forms with disabled states
- **✅ Validation**: Client and server-side validation with Zod schemas
- **🚨 Error Handling**: User-friendly error messages with inline validation
- **🔍 SEO-Friendly**: Clean URLs with slugified titles

### Security & Performance
- **🔒 Row Level Security**: Database-level access control on all tables
- **🛡️ Defense in Depth**: Application + RLS security layers
- **👤 Ownership Verification**: Server-side checks before all mutations
- **📊 Indexed Queries**: Optimized RLS column indexes for performance
- **🔑 JWT Authentication**: Secure token-based auth with Supabase GoTrue

## 📸 Screenshots

### Authentication

**User Signup**
![Signup Page](docs/images/signup.png)
*Create an account to start publishing posts*

**User Login**
![Login Page](docs/images/login.png)
*Secure JWT-based authentication with Supabase GoTrue*

### Post Management

**Create Post**
![Create Post](docs/images/create_post.png)
*Rich text editor with tag support - add comma-separated tags, save as draft or publish immediately*

**Posts Listing (Homepage)**
![Posts List](docs/images/blogs_list.png)
*Paginated post archive with 10 posts per page - browse all published content*

**Post Detail with Comments**
![Post Detail](docs/images/post_detail_and_comment.png)
*View full post content, approved comments, and public comment submission form (no auth required)*

### Tag System

**Browse by Tags**
![All Tags](docs/images/all_tags.png)
*Discover posts by topic - click any tag to filter posts*

### Comment Moderation

**Moderation Queue**
![Approve/Reject Comments](docs/images/approve_reject_comment.png)
*Review pending comments on your posts - approve or reject with one click, real-time pending count badge in header*

## 📁 Project Structure

```
web/
├── app/
│   ├── (auth)/              # Auth pages (login, signup)
│   ├── posts/               # Post CRUD + listing
│   │   ├── [slug]/         # View post + comments
│   │   ├── [slug]/edit/    # Edit post
│   │   ├── new/            # Create post
│   │   └── actions.ts      # Post server actions
│   ├── tags/
│   │   └── [slug]/         # Tag filter pages
│   ├── comments/
│   │   └── actions.ts      # Comment server actions
│   ├── moderation/
│   │   └── page.tsx        # Moderation queue
│   └── page.tsx            # Homepage with pagination
├── components/
│   ├── posts/              # PostCard, PostActions, Forms
│   ├── comments/           # CommentForm, CommentList, ModerationQueue
│   └── layout/             # Header (with pending count badge)
├── lib/
│   └── validations/        # Zod schemas (post, comment)
└── utils/supabase/         # Supabase client utilities

supabase/
├── migrations/
│   ├── 20251210_security_baseline.sql
│   └── 20251211_microblog_cms_schema.sql
├── config.toml
└── Makefile                # 60+ automation commands
```

## 🎯 Quick Start

### Prerequisites

- **Node.js** 18+ and **pnpm**
- **Docker** (for Supabase local)
- **Supabase CLI**: `brew install supabase/tap/supabase`
- **Make** (comes with macOS/Linux)

### Initial Setup

```bash
# 1. Clone repository
git clone <repo-url>
cd SDD_demo

# 2. Complete setup (Supabase + dependencies + types)
make setup

# 3. Configure environment
cp web/.env.example web/.env.local
make status  # Copy anon key and API URL to .env.local

# 4. Start development servers
make start      # Terminal 1: Supabase services
make web-dev    # Terminal 2: Next.js app
```

### Access Points

| Service | URL | Purpose |
|---------|-----|---------|
| **Microblog CMS** | http://localhost:3000 | Main application |
| **Supabase Studio** | http://localhost:54323 | Database management |
| **Email Testing** | http://localhost:54324 | View auth emails |

### First Steps

1. **Sign up** at http://localhost:3000/signup
2. **Create a post** at http://localhost:3000/posts/new
3. **Add tags** (comma-separated: react, nextjs, typescript)
4. **Publish** and view on homepage
5. **Submit a comment** (public, no auth required)
6. **Moderate comments** at http://localhost:3000/moderation

## 🏗️ Technical Architecture

### Tech Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| **Frontend** | Next.js (App Router) | 16.0.8 |
| **UI Framework** | React | 19.2.1 |
| **Language** | TypeScript | 5 (strict mode) |
| **Styling** | TailwindCSS | 4 |
| **Backend** | Supabase | - |
| **Database** | PostgreSQL | 17 |
| **Auth** | Supabase GoTrue | - |
| **Validation** | Zod + react-hook-form | - |
| **Linting** | Biome.js | - |
| **Package Manager** | pnpm | - |

### Database Schema

```sql
-- Posts: Main content with status workflow
posts (
  id UUID PRIMARY KEY,
  author_id UUID REFERENCES auth.users,
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  content TEXT NOT NULL,
  status post_status NOT NULL DEFAULT 'draft',
  published_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
)

-- Tags: Normalized with unique slugs
tags (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
)

-- Post-Tags: Junction table for many-to-many
post_tags (
  post_id UUID REFERENCES posts ON DELETE CASCADE,
  tag_id UUID REFERENCES tags ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag_id)
)

-- Comments: Public submission with moderation
comments (
  id UUID PRIMARY KEY,
  post_id UUID REFERENCES posts ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  author_email TEXT NOT NULL,
  content TEXT NOT NULL,
  status comment_status DEFAULT 'pending',
  moderated_by UUID REFERENCES auth.users,
  moderated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
)
```

### Content Workflow

```
┌─────────────────────────────────────────────────────────────┐
│                        POST LIFECYCLE                        │
└─────────────────────────────────────────────────────────────┘

Author Creates Post → Draft Status
         ↓
    Add/Edit Tags (normalized, deduplicated)
         ↓
    Publish Post → Sets published_at, status='published'
         ↓
    Visible on Homepage + Tag Pages
         ↓
    Public Can Comment → status='pending'
         ↓
    Author Moderates → Approve/Reject
         ↓
    Approved Comments Visible to Public
         ↓
    Unpublish (if needed) → Back to Draft
         ↓
    Soft Delete → Sets deleted_at (recoverable)
```

### Security Model

**Row Level Security (RLS) Policies:**

```sql
-- Posts: Authors see own drafts, public sees published
CREATE POLICY "posts_select" ON posts
  FOR SELECT TO authenticated, anon
  USING (
    status = 'published' AND deleted_at IS NULL
    OR (auth.uid() IS NOT NULL AND auth.uid() = author_id)
  );

-- Comments: Authors see all on their posts, public sees approved
CREATE POLICY "comments_select" ON comments
  FOR SELECT TO authenticated, anon
  USING (
    status = 'approved'
    OR (auth.uid() IS NOT NULL AND EXISTS (
      SELECT 1 FROM posts WHERE posts.id = post_id AND posts.author_id = auth.uid()
    ))
  );

-- Tags: Public read, authenticated create
CREATE POLICY "tags_select" ON tags FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY "tags_insert" ON tags FOR INSERT TO authenticated WITH CHECK (true);

-- Post-Tags: Follows post ownership
CREATE POLICY "post_tags_select" ON post_tags
  FOR SELECT TO authenticated, anon
  USING (EXISTS (
    SELECT 1 FROM posts WHERE posts.id = post_id
    AND (status = 'published' AND deleted_at IS NULL OR auth.uid() = author_id)
  ));
```

### Key Patterns

1. **Tag Normalization**: Lowercase + trim + Set deduplication prevents duplicates
2. **Slug Generation**: URL-friendly identifiers from titles
3. **Junction Tables**: Many-to-many with composite primary keys
4. **Soft Delete**: Timestamp-based deletion for recovery
5. **Status Workflow**: Enum-based state transitions (draft ↔ published)
6. **Server Actions**: `'use server'` functions with Zod validation
7. **Optimistic UI**: revalidatePath() after mutations
8. **Form Handling**: Uncontrolled inputs with react-hook-form + Zod

## 🧪 Testing & Quality

### Manual Testing Checklist

**Post Management:**
- [ ] Create draft post with tags
- [ ] Publish post (visible on homepage)
- [ ] Edit post (add/remove tags)
- [ ] Unpublish post (removed from homepage)
- [ ] Delete post (soft delete with deleted_at)
- [ ] Verify duplicate tags deduplicated

**Tag System:**
- [ ] Tags normalized (lowercase, trimmed)
- [ ] Browse posts by tag (/tags/[slug])
- [ ] Tag pages show correct post count
- [ ] Empty tag pages show "No posts found"

**Comments:**
- [ ] Submit comment (no auth required)
- [ ] Comment enters pending status
- [ ] Pending count badge updates in header
- [ ] Approve comment (visible to public)
- [ ] Reject comment (hidden from public)
- [ ] Delete comment

**Pagination:**
- [ ] Navigate through multiple pages
- [ ] Previous/Next buttons disabled correctly
- [ ] Invalid page numbers default to page 1
- [ ] Empty states show appropriate messages

**Security:**
- [ ] Unauthenticated users can't create posts
- [ ] Users can't edit/delete others' posts
- [ ] Users can only moderate comments on their posts
- [ ] RLS policies enforced (test with different users)

### Build & Lint

```bash
# Type check
cd web && pnpm build

# Lint
cd web && pnpm lint

# Or use Makefile
make web-build
make web-lint
```

### Database Validation

```bash
# Check RLS policies
make status
# Open Studio → Table Editor → View policies

# Test queries
psql postgresql://postgres:postgres@localhost:54322/postgres
SELECT * FROM posts;  -- Should respect RLS
```

## 🛠️ Development Workflows

### Creating Content (User Flow)

```bash
# 1. Sign up / Login
Navigate to /signup or /login

# 2. Create a post
/posts/new
- Enter title, content, tags (comma-separated)
- Save as draft or publish immediately

# 3. Manage posts
/ (homepage) → View your published posts
/posts/[slug]/edit → Edit post
- Update content, add/remove tags
- Publish/unpublish/delete

# 4. Moderate comments
/moderation → View pending comments
- Approve/reject comments on your posts
- Real-time pending count in header badge

# 5. Browse by tag
/tags/[slug] → View all posts with that tag
```

### Development Workflows

#### Adding a Feature

```bash
# 1. Create migration
make migration-new name="add_feature_table"

# 2. Edit migration SQL
vim supabase/migrations/YYYYMMDDHHMMSS_add_feature_table.sql

# 3. Apply migration + generate types
make db-reset
make gen-types

# 4. Implement feature (Server Actions + Components)
# - Create actions.ts with 'use server' + Zod validation
# - Create components with 'use client' for interactivity
# - Add RLS policies in migration

# 5. Test locally
make web-dev

# 6. Deploy
make remote-deploy
```

#### Syncing with Production

```bash
# Pull latest schema
make db-pull

# Reset local DB
make db-reset

# Update types
make gen-types
```

#### Debugging

```bash
# Health check
make doctor

# View logs
make logs-db
make logs-api

# Test connections
make test-all
```

### Makefile Commands

| Command | Purpose |
|---------|---------|
| `make setup` | Complete initial setup |
| `make start` | Start Supabase services |
| `make stop` | Stop all services |
| `make web-dev` | Start Next.js dev server |
| `make web-build` | Build Next.js for production |
| `make web-lint` | Run Biome.js linter |
| `make db-reset` | Reset database with migrations |
| `make gen-types` | Generate TypeScript types |
| `make migration-new name="xyz"` | Create new migration |
| `make remote-deploy` | Deploy to production |
| `make help` | Show all commands |

See [MAKEFILE_GUIDE.md](./docs/MAKEFILE_GUIDE.md) for full reference.

## 🔐 Security Features

### Defense in Depth

**Layer 1: Database Grants**
```sql
GRANT SELECT, INSERT, UPDATE, DELETE ON posts TO authenticated;
GRANT SELECT ON posts TO anon;  -- Read-only for public
```

**Layer 2: Row Level Security (RLS)**
```sql
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE posts FORCE ROW LEVEL SECURITY;

-- Policies enforce WHO can access WHICH rows
CREATE POLICY "posts_select" ON posts FOR SELECT
  USING (status = 'published' OR auth.uid() = author_id);
```

**Layer 3: Application Logic**
```typescript
// Server Actions verify ownership
const { data: { user } } = await supabase.auth.getUser()
if (!user) return { error: 'Unauthorized' }

const { data: post } = await supabase
  .from('posts')
  .select('author_id')
  .eq('id', id)
  .single()

if (post.author_id !== user.id) return { error: 'Forbidden' }
```

**Layer 4: Input Validation**
```typescript
// Zod schemas validate all inputs
const postSchema = z.object({
  title: z.string().min(1).max(200),
  content: z.string().min(1).max(50000),
  tags: z.array(z.string().min(1).max(50)).max(10)
})
```

### Security Checklist (All ✅)

- ✅ RLS enabled + forced on all tables
- ✅ Policies specify role (`TO authenticated` / `TO anon`)
- ✅ NULL checks in policies (`auth.uid() IS NOT NULL`)
- ✅ Indexes on RLS columns for performance
- ✅ Auth checks in all server actions
- ✅ Ownership verification before mutations
- ✅ Zod validation on all inputs
- ✅ Error sanitization (no DB details leaked)
- ✅ User-specific fields set explicitly (`author_id`)
- ✅ Public actions limited to safe operations

## 📚 Documentation

### Implementation Guides

- **[AGENTS.md](./AGENTS.md)** - Complete agent guidelines with CMS implementation patterns
- **[ARCHITECTURE.md](./ARCHITECTURE.md)** - System design and data flow
- **[MAKEFILE_GUIDE.md](./docs/MAKEFILE_GUIDE.md)** - Command reference (60+ commands)
- **[FEATURE_IMPLEMENTATION_CHECKLIST.md](./docs/FEATURE_IMPLEMENTATION_CHECKLIST.md)** - Pre-build checklist

### Security Documentation

- **[AI_AGENT_SECURITY_GUIDE.md](./docs/AI_AGENT_SECURITY_GUIDE.md)** - Security patterns and vulnerabilities
- **[SUPABASE_DEVELOPMENT_CONVENTIONS.md](./docs/SUPABASE_DEVELOPMENT_CONVENTIONS.md)** - Development best practices
- **[Security Checklist](./docs/AI_AGENT_SECURITY_GUIDE.md#section-8)** - Security audit checklist

### Microblog CMS Patterns

The following patterns are documented in AGENTS.md:

1. **Tag Normalization** - Lowercase + trim + Set deduplication
2. **Slug Generation** - URL-friendly identifiers from titles
3. **Junction Tables** - Many-to-many with composite PKs
4. **Comment Moderation** - Pending → Approved/Rejected workflow
5. **Pagination** - Server-side with previous/next controls
6. **Public vs Auth Actions** - Security boundaries
7. **Form Patterns** - Uncontrolled inputs with react-hook-form
8. **Soft Delete** - Timestamp-based deletion
9. **Status Workflow** - Draft ↔ Published transitions

### Spec-Driven Development

This project uses `.specify/` workflow for structured feature development:

```bash
# Create new feature spec
/speckit.new "Feature description"

# Generate implementation plan
/speckit.plan

# Generate task breakdown
/speckit.tasks

# Review implementation
/review
```

See [docs/agentic/](./docs/agentic/) for complete workflow documentation.

## 📊 Service URLs (Local)

| Service | URL | Description |
|---------|-----|-------------|
| **Web App** | http://localhost:3000 | Next.js application |
| **Supabase Studio** | http://localhost:54323 | Database management UI |
| **API** | http://localhost:54321 | REST & GraphQL API |
| **Inbucket** | http://localhost:54324 | Email testing |
| **Database** | `postgresql://postgres:postgres@localhost:54322/postgres` | Direct DB connection |

Get all URLs: `make urls`

## 🧪 Testing

```bash
# Test database connection
make test-db

# Test API endpoint
make test-api

# Run all tests
make test-all

# Full health check
make doctor
```

## 📦 Deployment

### Deploy to Production

```bash
# 1. Link to remote project
make link ref="your-project-ref"

# 2. Deploy migrations (with confirmation)
make remote-deploy

# 3. Deploy Edge Functions (if any)
make remote-functions-deploy
```

### Backup Before Deploy

```bash
# Create backup
make backup

# Backup is saved to: backups/YYYYMMDD_HHMMSS/
```

## 🚀 Deployment

### Deploy to Production

```bash
# 1. Link to remote project
make link ref="your-project-ref"

# 2. Deploy migrations (with confirmation)
make remote-deploy

# 3. Verify deployment
# - Check Supabase Dashboard
# - Test production URL
# - Verify RLS policies active
```

### Pre-Deployment Checklist

- [ ] All migrations tested locally
- [ ] TypeScript build passes (`make web-build`)
- [ ] Lint checks pass (`make web-lint`)
- [ ] Security audit complete (RLS policies)
- [ ] Environment variables configured
- [ ] Backup created (`make backup`)

## 🛟 Troubleshooting

### Services won't start

```bash
make stop
docker ps -a
make prune
make start
```

### Database connection fails

```bash
make test-db
make logs-db
make db-reset
```

### Migrations out of sync

```bash
make migration-repair
make db-reset
```

### Types not updating

```bash
make gen-types
# Check: web/types/supabase.ts
```

### Complete reset (nuclear option)

```bash
make reset-all  # Type 'DELETE' to confirm
make setup
```

### Common Issues

**Duplicate tags error:**
- Fixed in v1.0 with Set deduplication
- Tags normalized (lowercase + trim) before insert

**Comments not showing:**
- Check status (must be 'approved' for public)
- Verify RLS policies in Supabase Studio

**Pending count not updating:**
- Hard refresh browser (Cmd+Shift+R)
- Check revalidatePath() in server actions

## 📚 Learning Resources

### Official Documentation
- [Supabase Documentation](https://supabase.com/docs)
- [Next.js 15 Documentation](https://nextjs.org/docs)
- [React 19 Documentation](https://react.dev)
- [TailwindCSS Documentation](https://tailwindcss.com/docs)
- [Zod Documentation](https://zod.dev)

### Project Documentation
- **[AGENTS.md](./AGENTS.md)** - Development guidelines + CMS patterns
- **[ARCHITECTURE.md](./ARCHITECTURE.md)** - System architecture
- **[docs/agentic/](./docs/agentic/)** - Agentic workflow guides
- **[specs/001-microblog-cms/](./specs/001-microblog-cms/)** - Feature specifications

## 🤝 Contributing

### Code Style

- **TypeScript**: Strict mode, explicit types
- **React**: Functional components, hooks
- **Server Actions**: `'use server'` + Zod validation
- **Client Components**: `'use client'` only when needed
- **Naming**: PascalCase for components, camelCase for functions, kebab-case for files
- **Imports**: Absolute imports with `@/` prefix

### Migration Guidelines

```bash
# Good naming (descriptive, actionable)
make migration-new name="create_posts_table_with_rls"
make migration-new name="add_published_at_to_posts"
make migration-new name="add_moderation_to_comments"

# Bad naming (vague, non-descriptive)
make migration-new name="update"
make migration-new name="fix"
make migration-new name="changes"
```

### Security Guidelines

**ALWAYS include when creating tables:**
1. RLS enabled + forced
2. Indexes on RLS columns
3. Policies for ALL operations (SELECT, INSERT, UPDATE, DELETE)
4. Grants matching intention (anon = read-only)
5. Ownership checks in policies

See [AI_AGENT_SECURITY_GUIDE.md](./docs/AI_AGENT_SECURITY_GUIDE.md) for complete checklist.

## 🐛 Known Issues

✅ **All known issues resolved:**
- ✅ Duplicate tags bug fixed (Set deduplication in v1.0)
- ✅ Security audit passed (12 RLS policies, 10/10 actions secure)

### Reporting Issues

1. Run `make doctor` for diagnostics
2. Check logs: `make logs-db` or `make logs-api`
3. Review [docs/](./docs/) for guidance
4. Try `make restart`
5. Last resort: `make reset-all`

## 📝 License

[Your License Here]

## 👨‍💻 Author

[Your Name]

---

## 🎯 Next Steps

### For Users

1. **Sign up** at http://localhost:3000/signup
2. **Create your first post** at /posts/new
3. **Explore features**:
   - Add tags to organize content
   - Publish and unpublish posts
   - Moderate comments from readers
   - Browse posts by tag

### For Developers

1. **Explore codebase**:
   - `web/app/posts/actions.ts` - Server action patterns
   - `web/components/` - React component patterns
   - `supabase/migrations/` - Database schema + RLS
   - `AGENTS.md` - Implementation patterns

2. **Experiment**:
   - Create a test migration: `make migration-new name="test"`
   - Generate types: `make gen-types`
   - Browse Supabase Studio: http://localhost:54323
   - Review RLS policies in Studio

3. **Build new features**:
   - Use `/speckit.new` for spec-driven development
   - Follow security checklist in AGENTS.md
   - Reference CMS implementation patterns
   - Test with `make web-build` and `make web-lint`

## 📊 Project Stats

- **Lines of Code**: ~2,000+ (TypeScript + SQL)
- **Database Tables**: 4 (posts, tags, post_tags, comments)
- **RLS Policies**: 12 (covering all operations)
- **Server Actions**: 10 (all auth-checked and validated)
- **React Components**: 15+ (forms, lists, moderation queue)
- **Migrations**: 2 (security baseline + CMS schema)
- **Documentation**: 9 implementation patterns documented

---

**Happy coding! 📝✨**

For help: `make help` or `make doctor`
