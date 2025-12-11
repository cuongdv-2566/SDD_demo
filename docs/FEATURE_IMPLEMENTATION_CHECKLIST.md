# Feature Implementation Checklist

**Purpose**: Questions to ask before implementing any new feature to prevent security vulnerabilities, technical debt, and architectural mistakes.

**Created**: 2025-11-28
**Maintained by**: Development Team

---

## 🎯 How to Use This Checklist

1. **Before writing any code**: Review all relevant sections
2. **During planning**: Document your answers in the feature specification
3. **Before deployment**: Verify all security and testing criteria are met
4. **After deployment**: Monitor for issues using the criteria defined here

---

## Table of Contents

1. [Security Questions](#1-security-questions)
2. [Database Schema Questions](#2-database-schema-questions)
3. [Authentication & Authorization Questions](#3-authentication--authorization-questions)
4. [Storage & File Upload Questions](#4-storage--file-upload-questions)
5. [Edge Functions & API Questions](#5-edge-functions--api-questions)
6. [Performance & Scalability Questions](#6-performance--scalability-questions)
7. [User Experience Questions](#7-user-experience-questions)
8. [Architecture & Design Questions](#8-architecture--design-questions)
9. [Testing Questions](#9-testing-questions)
10. [Deployment & Operations Questions](#10-deployment--operations-questions)

---

## 1. Security Questions

### Row Level Security (RLS)

- [ ] **Does this table need RLS?**
  - ✅ Yes, if table contains user-owned data
  - ✅ Yes, if table has sensitive information
  - ❌ No, only if table is truly public reference data

- [ ] **What operations should users be able to perform?**
  - SELECT: Who can read this data?
  - INSERT: Who can create new records?
  - UPDATE: Who can modify existing records?
  - DELETE: Should users be able to delete, or should we use soft-delete?

- [ ] **Do I have complete RLS policies?**
  - [ ] Policy for SELECT operations
  - [ ] Policy for INSERT operations (with WITH CHECK clause)
  - [ ] Policy for UPDATE operations (with USING and WITH CHECK clauses)
  - [ ] Policy for DELETE operations (or soft-delete alternative)

- [ ] **Are my RLS policies tested?**
  - [ ] Test as `anon` role (unauthenticated)
  - [ ] Test as `authenticated` role (logged-in user)
  - [ ] Test as different users (can User A access User B's data?)
  - [ ] Test with `service_role` (admin operations)

### Database Grants

- [ ] **What grants are necessary?**
  - Prefer: `GRANT SELECT` for read-only access
  - Careful: `GRANT INSERT, UPDATE` - ensure RLS policies exist
  - Avoid: `GRANT DELETE` - use soft-delete instead
  - Never: `GRANT ALL` - too permissive

- [ ] **Should `anon` role have access?**
  - ⚠️ Almost always NO for write operations
  - ✅ OK for SELECT on public reference data
  - ⚠️ Requires rate limiting if INSERT allowed (e.g., feedback forms)

- [ ] **Have I audited dangerous grants?**
  ```sql
  -- Run this query to check for risky permissions
  SELECT grantee, table_schema, table_name, privilege_type
  FROM information_schema.table_privileges
  WHERE grantee IN ('anon', 'authenticated')
    AND table_schema IN ('public', 'storage')
    AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE')
  ORDER BY 1, 2, 3, 4;
  ```

### Data Security

- [ ] **Does this feature handle sensitive data?**
  - Passwords: Use `auth.users` table, never store plaintext
  - PII (email, phone): Encrypt at rest, audit access
  - Financial data: Extra validation, audit trail required
  - User content: Consider privacy implications

- [ ] **Is input validation comprehensive?**
  - [ ] Client-side validation (UX feedback)
  - [ ] Server-side validation (security)
  - [ ] Database constraints (last line of defense)
  - [ ] Zod schemas defined for all inputs

- [ ] **Are there any SSRF vulnerabilities?**
  - [ ] User-provided URLs are validated
  - [ ] Internal endpoints are not accessible
  - [ ] Webhook URLs are whitelisted

### Authentication Requirements

- [ ] **What authentication level is required?**
  - Public: No authentication (use `anon` role)
  - User: Authenticated users only (check `auth.uid()`)
  - Admin: Service role or admin flag required
  - MFA: Multi-factor authentication required

- [ ] **Password requirements (if implementing auth):**
  - [ ] Minimum 8 characters
  - [ ] Complexity requirements enforced
  - [ ] Common password list checked
  - [ ] Password strength indicator shown to users

---

## 2. Database Schema Questions

### Table Design

- [ ] **Should users be able to delete records?**
  - Consider: Soft-delete (add `deleted_at timestamptz` column)
  - Benefit: Data recovery, audit trail, referential integrity
  - Alternative: Hard-delete only via service role

- [ ] **Do I need audit tracking?**
  - [ ] `created_at timestamptz DEFAULT now()`
  - [ ] `updated_at timestamptz DEFAULT now()` (with trigger)
  - [ ] `created_by uuid REFERENCES auth.users(id)`
  - [ ] `updated_by uuid` (for sensitive operations)

- [ ] **What indexes are needed?**
  - [ ] Primary key index (automatic)
  - [ ] Foreign key indexes (for JOIN performance)
  - [ ] Query-specific indexes (based on WHERE clauses)
  - [ ] Full-text search indexes (for search features)

- [ ] **Are migrations reversible?**
  - [ ] Write corresponding `DOWN` migration
  - [ ] Test rollback locally (`make migration-down`)
  - [ ] Document data loss risks
  - [ ] Plan for production rollback

### Relationships

- [ ] **What happens when parent records are deleted?**
  - `ON DELETE CASCADE`: Children deleted automatically
  - `ON DELETE SET NULL`: Foreign key set to null
  - `ON DELETE RESTRICT`: Prevent deletion if children exist
  - Soft-delete: Hide parent + children with policy

- [ ] **Are foreign keys indexed?**
  ```sql
  -- Always index foreign keys for JOIN performance
  CREATE INDEX idx_articles_author_id ON articles(author_id);
  CREATE INDEX idx_comments_article_id ON comments(article_id);
  ```

---

## 3. Authentication & Authorization Questions

### User Permissions

- [ ] **Who can perform this action?**
  - Owner only: `auth.uid() = user_id`
  - Public: `true`
  - Admin: Check `is_admin` flag or role
  - Team members: Check junction table

- [ ] **What happens if user is not authenticated?**
  - Redirect to login page
  - Show error message
  - Allow partial access (preview mode)

- [ ] **How do I handle authorization errors?**
  - HTTP 401: Unauthenticated (not logged in)
  - HTTP 403: Forbidden (logged in but insufficient permissions)
  - HTTP 404: Not found (hide existence of resource)

### Session Management

- [ ] **Does middleware handle session refresh?**
  - [ ] Check `web/middleware.ts` is configured
  - [ ] JWT tokens auto-refresh on expiry
  - [ ] Protected routes redirect to login

- [ ] **What about token expiration?**
  - Default: 1 hour access token, 7 day refresh token
  - Handle: Redirect to login on refresh token expiry
  - Consider: "Remember me" option for longer sessions

---

## 4. Storage & File Upload Questions

### Upload Configuration

- [ ] **What file types are allowed?**
  - Images: `image/jpeg`, `image/png`, `image/webp`, `image/gif`
  - Documents: `application/pdf`
  - Archives: `application/zip`
  - Reject: Executables, scripts, unknown types

- [ ] **What is the maximum file size?**
  - Consider: User experience (progress bar needed?)
  - Consider: Server limits (Edge Function 10MB, Supabase 50MB)
  - Consider: Bandwidth costs
  - Implement: Client-side validation + server-side enforcement

- [ ] **Do I need upload progress tracking?**
  - Small files (<5MB): Not necessary
  - Medium files (5-20MB): Recommended
  - Large files (>20MB): Essential
  - Implementation: Use presigned URLs + XHR progress events

### Storage Security

- [ ] **Who can access uploaded files?**
  - Private: Only owner (RLS policy on `storage.objects`)
  - Shared: Team members or public link
  - Public: Anyone with URL
  - Temporary: Presigned URLs with expiration

- [ ] **Are storage buckets secured?**
  ```sql
  -- Run storage security audit
  SELECT name, public
  FROM storage.buckets
  WHERE public = true;  -- Verify these SHOULD be public
  ```

- [ ] **Is file content validated?**
  - [ ] Check MIME type matches file extension
  - [ ] Validate file headers (magic numbers)
  - [ ] Scan for malicious content (if high-risk)
  - [ ] Reject files with incorrect extensions

### File Processing

- [ ] **Do files need processing after upload?**
  - Image resize: Thumbnail generation
  - Image optimization: Compression, format conversion
  - Archive extraction: ZIP → individual files
  - Background processing: Use Edge Functions + webhooks

- [ ] **How soon do you need processing results?**
  - Immediate (<5s): Synchronous processing (risky for large files)
  - Soon (<30s): Asynchronous with polling
  - Eventually: Background job queue (recommended)

- [ ] **What happens if processing fails?**
  - [ ] Job status tracked in database
  - [ ] User notified of failure
  - [ ] Retry mechanism implemented
  - [ ] Failed jobs logged for debugging

---

## 5. Edge Functions & API Questions

### Function Design

- [ ] **Should this be an Edge Function or Server Action?**
  - **Edge Function** if:
    - External API calls needed
    - Long-running background task
    - Webhook receiver
    - File processing required
  - **Server Action** if:
    - Simple CRUD operation
    - Form submission handling
    - Direct database access sufficient

- [ ] **What is the expected execution time?**
  - Quick (<1s): OK for synchronous calls
  - Medium (1-10s): Add progress indication
  - Long (>10s): Must be asynchronous

- [ ] **How do I handle timeouts?**
  - Edge Functions: 10-minute timeout
  - Server Actions: Depends on hosting (Vercel: 10s default)
  - Solution: Break into smaller tasks or use job queue

### Error Handling

- [ ] **What errors can occur?**
  - Network errors: Retry with exponential backoff
  - Validation errors: Return to user with clear message
  - Authorization errors: Log and return 403
  - System errors: Log to monitoring service

- [ ] **Are errors logged properly?**
  - [ ] Use `console.error()` for errors
  - [ ] Include context (user ID, request ID)
  - [ ] Avoid logging sensitive data
  - [ ] Send to monitoring service (e.g., Sentry)

### API Security

- [ ] **Is the function authenticated?**
  ```typescript
  const authHeader = req.headers.get('authorization')
  if (!authHeader) {
    return new Response('Unauthorized', { status: 401 })
  }
  ```

- [ ] **Are inputs validated?**
  - [ ] Use Zod schemas for validation
  - [ ] Check required fields exist
  - [ ] Validate data types and formats
  - [ ] Sanitize inputs to prevent injection

- [ ] **Is rate limiting needed?**
  - Public endpoints: Yes (prevent abuse)
  - Authenticated endpoints: Usually yes
  - Admin endpoints: Less critical but recommended
  - Implementation: Use Supabase rate limiting or Upstash Redis

---

## 6. Performance & Scalability Questions

### Query Performance

- [ ] **Will this query scale?**
  - [ ] `EXPLAIN ANALYZE` shows good performance
  - [ ] Indexes exist on WHERE/JOIN columns
  - [ ] No N+1 query problems
  - [ ] Pagination implemented for large result sets

- [ ] **Are there any full table scans?**
  ```sql
  EXPLAIN ANALYZE
  SELECT * FROM articles WHERE created_at > '2025-01-01';
  -- Look for "Seq Scan" - add index if found
  ```

### Caching Strategy

- [ ] **Can this data be cached?**
  - Reference data: Yes (long TTL)
  - User-specific data: Carefully (consider privacy)
  - Real-time data: No
  - Static content: Yes (CDN)

- [ ] **How do I invalidate cache?**
  - Time-based: TTL expiration
  - Event-based: `revalidatePath()` after mutations
  - Manual: Clear cache on demand

### Resource Limits

- [ ] **What are the resource constraints?**
  - Database: Connection pool size, query timeout
  - Storage: Bandwidth, file size limits
  - Edge Functions: Memory (128MB), execution time (10min)
  - Rate limits: Requests per minute

- [ ] **How many concurrent users expected?**
  - <10: Current setup OK
  - 10-100: Monitor performance, optimize queries
  - 100-1000: Add caching, consider read replicas
  - 1000+: Architectural review needed

---

## 7. User Experience Questions

### Feedback & Progress

- [ ] **Does user know what's happening?**
  - Loading states: Show spinner or progress bar
  - Success states: Confirmation message
  - Error states: Clear error messages with guidance
  - Background tasks: Status tracking UI

- [ ] **How long will user wait?**
  - <100ms: Instant (no loading indicator needed)
  - 100ms-1s: Show loading spinner
  - 1-5s: Show loading message ("Processing...")
  - 5s+: Show progress bar or percentage

### Error Recovery

- [ ] **Can user retry failed operations?**
  - [ ] Retry button on error messages
  - [ ] Idempotent operations (safe to retry)
  - [ ] Clear guidance on next steps

- [ ] **What happens if user leaves during operation?**
  - Form submission: Show "Unsaved changes" warning
  - File upload: Resume upload or show recovery option
  - Background job: Continue in background, notify when done

### Accessibility

- [ ] **Is this feature accessible?**
  - [ ] Keyboard navigation works
  - [ ] Screen reader compatible (ARIA labels)
  - [ ] Color contrast meets WCAG standards
  - [ ] Focus indicators visible

---

## 8. Architecture & Design Questions

### Trade-offs

- [ ] **What are the architectural trade-offs?**
  - Performance vs. complexity
  - Reliability vs. development time
  - User experience vs. resource costs
  - Feature richness vs. maintainability

- [ ] **Have I documented design decisions?**
  - [ ] Create `ARCHITECTURE_TRADEOFFS.md` for complex features
  - [ ] Explain why chosen approach is better than alternatives
  - [ ] Document rejected approaches and reasons

### Future Considerations

- [ ] **How will this feature evolve?**
  - What additional requirements might come?
  - How easily can this be extended?
  - What technical debt am I creating?

- [ ] **What happens at scale?**
  - 10x users: Will current design work?
  - 100x users: What needs to change?
  - Different regions: Multi-region considerations?

### Dependencies

- [ ] **What external dependencies exist?**
  - Third-party APIs: What if they're down?
  - Libraries: Are they maintained, secure?
  - Services: Single points of failure?

---

## 9. Testing Questions

### Test Coverage

- [ ] **What types of tests are needed?**
  - [ ] Unit tests: Individual functions
  - [ ] Integration tests: Database + API
  - [ ] E2E tests: Full user flows
  - [ ] Security tests: RLS policies, auth

- [ ] **Have I tested edge cases?**
  - [ ] Empty input
  - [ ] Maximum input
  - [ ] Invalid input
  - [ ] Concurrent operations
  - [ ] Network failures

### Test Data

- [ ] **Can I test locally?**
  - [ ] `make db-reset` creates test data
  - [ ] `seed.sql` has realistic scenarios
  - [ ] Test accounts exist for different roles

- [ ] **Have I tested in production-like environment?**
  - [ ] Staging environment matches production
  - [ ] Load testing performed
  - [ ] Backup/restore tested

---

## 10. Deployment & Operations Questions

### Deployment Safety

- [ ] **Can this be rolled back?**
  - [ ] Database migrations are reversible
  - [ ] Feature flags allow disabling
  - [ ] Backup exists before deployment

- [ ] **What is the rollback plan?**
  - [ ] Steps documented
  - [ ] Tested locally
  - [ ] Data loss risks identified
  - [ ] Rollback time estimated

### Monitoring

- [ ] **How will I know if it's working?**
  - [ ] Success metrics defined
  - [ ] Error rates monitored
  - [ ] Performance metrics tracked
  - [ ] User feedback collected

- [ ] **What alerts are needed?**
  - Error rate spike
  - Slow query performance
  - Failed background jobs
  - Storage quota approaching limit

### Documentation

- [ ] **Is feature documented?**
  - [ ] User-facing: How to use
  - [ ] Developer-facing: How it works
  - [ ] Operations: How to monitor/troubleshoot
  - [ ] Issue documentation: Known issues and fixes

---

## 📝 Feature Specification Template

Use this template to document your answers to the above questions:

```markdown
# Feature: [Feature Name]

**Date**: YYYY-MM-DD
**Author**: Your Name
**Status**: Planning | In Progress | Complete

## Overview
Brief description of feature

## Security Review
- [ ] RLS policies defined and tested
- [ ] Database grants audited
- [ ] Input validation comprehensive
- [ ] Authentication requirements clear

## Database Changes
- Tables: List new/modified tables
- Indexes: List new indexes
- Migrations: Link to migration files

## API Design
- Endpoints: List new endpoints/functions
- Error handling: How errors are handled
- Rate limiting: What limits apply

## Testing Plan
- Unit tests: What's tested
- Integration tests: End-to-end flows
- Security tests: RLS policy tests

## Deployment Plan
- Timeline: When to deploy
- Rollback: How to rollback
- Monitoring: What to monitor

## Open Questions
- Question 1: Answer or "To be determined"
- Question 2: Answer or "To be determined"
```

---

## 🎓 Learning from Past Issues

Review these issue documents to learn from past mistakes:

- `issues/003-batch-upload-image-urls-not-accessible.md` - Storage URL configuration
- `issues/004-edge-function-authentication-vulnerability.md` - Authentication in Edge Functions
- `issues/008-critical-ssrf-vulnerability.md` - SSRF prevention

---

## 🔗 Related Documentation

- [Security Best Practices](./security/SUPABASE_SECURITY_QUICK_START.md)
- [Pentestly Questions to Ask](./security/PENTESTLY_QUESTIONS_TO_ASK.md) ⭐ **Question-driven security from real pentests**
- [Architecture Guide](./ARCHITECTURE.md)
- [Architecture Trade-offs](./ARCHITECTURE_TRADEOFFS.md)
- [Migration Guide](./MIGRATION_QUICK_REF.md)
- [Testing Guide](./START_TESTING_HERE.md)

---

## 📌 Quick Reference Checklist

Before starting ANY feature:

- [ ] Read this entire document
- [ ] Answer all relevant questions in feature spec
- [ ] Review security best practices
- [ ] Check for similar existing features
- [ ] Discuss architectural trade-offs with team
- [ ] Write tests before implementation
- [ ] Document design decisions
- [ ] Plan rollback strategy

---

**Remember**: Spending 30 minutes on planning prevents hours of debugging and refactoring later!

**Last Updated**: 2025-11-28
