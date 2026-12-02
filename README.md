# PrintForge Studio

A full-stack, multi-division web-to-print platform built with Next.js 16, React 19, TypeScript, Tailwind CSS v4, and Supabase. Customers can configure custom print dimensions, design artwork within constrained printable zones, merge CSV variable data, approve versioned proofs, and reorder in one click. The internal production console manages the job pipeline from quote to completion and generates server-side print-ready archives.

## Key Features

- **Six Print Divisions:** Labels & Stickers, Race & Event Numbers, MTB Boards, Stamps, Trophies, and Laser-Cut Work—powered by a single parameter-driven product schema without duplicate SKUs.
- **Instant Pricing Engine:** Deterministic client- and server-side calculation scaling by print area ($\text{cm}^2$), material multiplier, finishing options, automatic volume-discount tiers, and 20% VAT.
- **Constrained Web-to-Print Designer:** In-browser editor locked to bleed and safe-zone boundaries, supporting text layers, logo uploads, finished artwork uploads (PDF, SVG, AI, PNG), and shrink-to-fit typography rules.
- **Server-Side Print & CSV Merge Engine:** Generates 300–600 DPI vector PDFs with crop marks and bleed, per-row variable-data PDFs from uploaded CSVs, and `OrderID_ProductType_Date_Output.zip` production packs using `pdf-lib`, `papaparse`, and `jszip`.
- **Proof Versioning & Approval Gate:** Tracks `v1`, `v2`, ... revisions with change-request notes and timestamps. Production print-pack downloads remain locked until a customer approves a proof revision.
- **Role-Based Dashboards:**
  - **Customer Dashboard (`/dashboard`):** Order history, pipeline tracking, active proof approvals, saved designs, one-click reorder, and downloadable VAT invoice PDFs.
  - **Admin Production Console (`/admin`):** Searchable job queue (`QUOTE → ORDER → ARTWORK → PROOF → PRODUCTION → COMPLETED`), proof revision uploads, approval-gated ZIP downloads, Xero-ready `ACCREC` invoice payloads, and division revenue analytics.

## Tech Stack

- **Frontend:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Backend & Storage:** Next.js Node.js Route Handlers, Supabase (PostgreSQL), `jose` (HS256 JWT), `bcryptjs`, `zod`
- **Document & Data Processing:** `pdf-lib`, `jszip`, `papaparse`

## Local Setup

### 1. Prerequisites
- Node.js `>= 22.0.0`
- A Supabase project

### 2. Database Setup
1. Open the **SQL Editor** in your Supabase project.
2. Paste and run the contents of `supabase/schema.sql` to create the tables, indexes, `service_role` grants, and initial seed data for the 6 divisions, products, and work gallery.

### 3. Environment Variables
Create a `.env.local` file in the project root:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
SUPABASE_SECRET_KEY=your_supabase_secret_key
JWT_SECRET=your_random_32_plus_char_secret

# Optional: Resend API key for live transactional email delivery
RESEND_API_KEY=
EMAIL_FROM=orders@printforge.local