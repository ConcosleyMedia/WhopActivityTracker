# Whop Community Engagement App

A comprehensive Next.js application for managing community engagement with user segmentation, automated messaging, and analytics for Whop creators.

## Features

- **User Synchronization**: Sync member data from Whop including course progress and social activity
- **Engagement Scoring**: Advanced algorithm to score user engagement and identify at-risk members
- **User Segmentation**: Pre-built segments (power users, at-risk, new members, etc.) with custom filtering
- **Campaign Management**: Create and send targeted messages to specific user segments
- **Automation Engine**: Automated workflows based on user behavior (welcome messages, re-engagement, etc.)
- **Analytics Dashboard**: Track engagement trends and campaign performance
- **Webhook Support**: Real-time updates from Whop for membership and payment events

## Getting Started

### Prerequisites

- Node.js 18+
- PostgreSQL database
- Whop app credentials

### Installation

1. **Clone and install dependencies**
   ```bash
   npm install
   ```

2. **Set up environment variables**
   ```bash
   cp .env.example .env
   # Fill in your Whop app credentials and database URL
   ```

3. **Set up database**
   ```bash
   npm run db:generate
   npm run db:push
   ```

4. **Initial data sync**
   ```bash
   npm run sync biz_your_company_id
   ```

5. **Set up automation rules**
   ```bash
   tsx scripts/setup-automation.ts biz_your_company_id
   ```

6. **Run the development server**
   ```bash
   npm run dev
   ```

Open [http://localhost:3000](http://localhost:3000) to view the dashboard.

## Project Structure

```
├── app/
│   ├── api/                    # API routes
│   ├── components/             # React components
│   ├── dashboard/              # Main dashboard
│   └── globals.css            # Global styles
├── lib/
│   ├── data/                  # Data services
│   ├── analytics/             # Analytics engine
│   ├── automation/            # Automation engine
│   └── database.ts            # Database config
├── prisma/
│   └── schema.prisma          # Database schema
└── scripts/                   # Utility scripts
```

## Core Components

### User Segmentation
- Power Users: High engagement with completed courses
- At Risk: Low recent activity
- New Members: Recently joined
- High Value: High spending members
- Course Junkies: Focus on learning
- Social Butterflies: Active in chat/forums

### Automation Rules
- Welcome new members
- Re-engage inactive users
- Congratulate course completions
- Check in with high-value users

### Campaign Analytics
- Delivery rates
- Open rates
- Response rates
- Engagement trends

## Environment Variables

```bash
DATABASE_URL="postgresql://..."
NEXT_PUBLIC_WHOP_APP_ID="app_..."
WHOP_API_KEY="your_api_key"
NEXT_PUBLIC_WHOP_COMPANY_ID="biz_..."
NEXT_PUBLIC_WHOP_AGENT_USER_ID="user_..."
WHOP_WEBHOOK_SECRET="your_webhook_secret"
```

## Deployment

### Building for Production

```bash
npm run build
npm start
```

### Setting up Webhooks

Configure webhooks in your Whop app settings:
- URL: `https://yourapp.com/api/webhooks`
- Events: `membership_went_valid`, `membership_went_invalid`, `payment_succeeded`

### Cron Jobs

Set up automated tasks:

```bash
# Hourly automation processing
0 * * * * cd /path/to/app && npm run automation

# Daily data sync
0 2 * * * cd /path/to/app && npm run sync biz_your_company_id
```

## Usage

1. **Dashboard**: View community overview and engagement metrics
2. **User Management**: Filter and segment users by engagement criteria
3. **Messaging**: Send targeted messages to specific user segments
4. **Automation**: Set up automated message flows based on user behavior
5. **Analytics**: Track campaign performance and engagement trends

## API Routes

- `POST /api/sync` - Sync user data
- `GET /api/users` - Fetch users with filters
- `GET /api/users/segments` - Get user segments
- `POST /api/campaigns/create` - Create campaign
- `POST /api/campaigns/send` - Send campaign
- `GET /api/analytics/engagement` - Get engagement data
- `POST /api/webhooks` - Handle Whop webhooks

## License

MIT License