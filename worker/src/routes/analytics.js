import { Hono } from "hono";
import { protect } from "../middleware/auth.js";

const analytics = new Hono();

// OWNER ANALYTICS
analytics.get("/", protect, async (c) => {
  try {
    const user = c.get("user");

    const pharmacy = await c.env.DB.prepare(`
      SELECT id
      FROM pharmacies
      WHERE owner_id = ?
    `).bind(user.id).first();

    if (!pharmacy) {
      return c.json({
        success: false,
        message: "Create your pharmacy profile first."
      }, 404);
    }

    const stats = await c.env.DB.prepare(`
      SELECT
        COUNT(CASE WHEN event_type = 'page_view' THEN 1 END) AS total_visits,
        COUNT(DISTINCT CASE
          WHEN event_type = 'page_view' AND visitor_id IS NOT NULL
          THEN visitor_id
        END) AS unique_visitors,
        COUNT(CASE
          WHEN event_type = 'page_view'
          AND date(created_at) = date('now')
          THEN 1
        END) AS today_visits,
        COUNT(CASE WHEN event_type = 'product_view' THEN 1 END) AS product_views,
        COUNT(CASE WHEN event_type = 'whatsapp_click' THEN 1 END) AS whatsapp_enquiries
      FROM pharmacy_analytics
      WHERE pharmacy_id = ?
    `).bind(pharmacy.id).first();

    const popularProducts = await c.env.DB.prepare(`
      SELECT
        p.id,
        p.name,
        p.category,
        COUNT(a.id) AS views
      FROM pharmacy_analytics a
      JOIN products p ON p.id = a.product_id
      WHERE a.pharmacy_id = ?
      AND a.event_type = 'product_view'
      GROUP BY p.id, p.name, p.category
      ORDER BY views DESC
      LIMIT 5
    `).bind(pharmacy.id).all();

    const dailyVisits = await c.env.DB.prepare(`
      SELECT
        date(created_at) AS visit_date,
        COUNT(*) AS visits
      FROM pharmacy_analytics
      WHERE pharmacy_id = ?
        AND event_type = 'page_view'
        AND date(created_at) >= date('now', '-6 days')
      GROUP BY date(created_at)
      ORDER BY visit_date ASC
    `).bind(pharmacy.id).all();

    return c.json({
      success: true,
      daily_visits: dailyVisits.results,
      stats: {
        total_visits: stats?.total_visits || 0,
        unique_visitors: stats?.unique_visitors || 0,
        today_visits: stats?.today_visits || 0,
        product_views: stats?.product_views || 0,
        whatsapp_enquiries: stats?.whatsapp_enquiries || 0
      },
      popular_products: popularProducts.results
    });

  } catch (error) {
    console.error("Owner analytics error:", error);

    return c.json({
      success: false,
      message: "Unable to fetch analytics."
    }, 500);
  }
});

export default analytics;
