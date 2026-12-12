export interface CsvCustomerRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  is18Plus: boolean;
  authProvider: 'email' | 'phone' | 'google' | 'guest' | string;
  loyaltyTier?: string;
  loyaltyPoints?: number;
  earnedPoints?: number;
  spentPoints?: number;
  createdAt: string;
  lastActivityAt: string;
  totalOrders: number;
  completedOrders: number;
  totalBookings: number;
  totalSpent: number;
  orders?: Array<{
    id: string;
    subtotal: number;
    status: string;
    itemsSummary: string;
  }>;
}

export interface CsvOrderRecord {
  id: string;
  userId?: string;
  customerName: string;
  customerEmail?: string;
  phone: string;
  address: string;
  diningMode: 'dine-in' | 'takeaway' | 'delivery' | string;
  itemsSummary: string;
  subtotal: number;
  status: string;
  is18Confirmed?: boolean;
  createdAt: string;
}

/**
 * Escapes a CSV cell according to RFC-4180 and neutralizes spreadsheet formula injection.
 * Preserves numeric values and valid E.164/local phone numbers cleanly while neutralizing
 * arbitrary strings beginning with '=', '@', tab, carriage return, or formula '+' / '-'.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '""';
  }
  if (typeof value === 'number') {
    return `"${Number.isFinite(value) ? value : 0}"`;
  }
  if (typeof value === 'boolean') {
    return `"${value ? 'Yes' : 'No'}"`;
  }

  let str = String(value).replace(/\r\n/g, ' | ').replace(/[\r\n]+/g, ' | ');
  const isCleanPhone = /^\+\d{1,3}[\s-]?\d{6,14}$/.test(str.trim());

  if (!isCleanPhone && (/^[=@\t\r]/.test(str) || /^[+-]/.test(str))) {
    str = `'${str}`;
  }

  return `"${str.replace(/"/g, '""')}"`;
}

export function formatCsvRow(columns: Array<unknown>): string {
  return columns.map(escapeCsvCell).join(',');
}

/**
 * Generates a single formatted UTF-8 BOM CSV containing the complete Customer & Order database:
 * - Export metadata summary
 * - Section 1: Complete Customer Directory with loyalty, spend, and order summaries
 * - Section 2: Complete Order Database enriched with linked customer email/account type
 */
export function buildCustomersAndOrdersCsv(
  customers: CsvCustomerRecord[],
  orders: CsvOrderRecord[],
  exportedAtIso: string = new Date().toISOString()
): string {
  const customerById = new Map<string, CsvCustomerRecord>();
  const customerByPhone = new Map<string, CsvCustomerRecord>();

  const normPhone = (raw: string) => String(raw || '').replace(/\D/g, '').slice(-10);

  for (const c of customers) {
    if (c.id) customerById.set(c.id, c);
    const p = normPhone(c.phone);
    if (p.length >= 10 && !customerByPhone.has(p)) {
      customerByPhone.set(p, c);
    }
  }

  const totalFoodRevenue = orders.reduce(
    (sum, o) => (o.status !== 'Cancelled' ? sum + (Number(o.subtotal) || 0) : sum),
    0
  );

  const lines: string[] = [];

  lines.push(formatCsvRow(['HOT & SPICY — COMPLETE CUSTOMER & ORDER DATABASE EXPORT']));
  lines.push(formatCsvRow(['Exported At (UTC)', exportedAtIso]));
  lines.push(formatCsvRow(['Total Customers', customers.length]));
  lines.push(formatCsvRow(['Total Orders', orders.length]));
  lines.push(formatCsvRow(['Total Active Order Revenue (INR)', totalFoodRevenue]));
  lines.push('');

  lines.push(formatCsvRow(['SECTION 1: COMPLETE CUSTOMER DATABASE']));
  lines.push(
    formatCsvRow([
      'Customer ID',
      'Customer Name',
      'Email',
      'Phone',
      'Address',
      'Account Type',
      '18+ Verified',
      'Loyalty Tier',
      'Available Loyalty Points',
      'Earned Points',
      'Spent Points',
      'Total Orders',
      'Completed Orders',
      'Total Bookings',
      'Lifetime Spend (INR)',
      'Order IDs',
      'Created At',
      'Last Activity At',
    ])
  );

  for (const c of customers) {
    const linkedOrders = Array.isArray(c.orders)
      ? c.orders.map((o) => `#${o.id} (₹${Number(o.subtotal) || 0} ${o.status})`).join('; ')
      : '';
    lines.push(
      formatCsvRow([
        c.id,
        c.name,
        c.email || '',
        c.phone || '',
        c.address || '',
        c.authProvider || 'guest',
        Boolean(c.is18Plus),
        c.loyaltyTier || (c.authProvider === 'guest' ? 'Guest' : 'Spicy Insider'),
        Number(c.loyaltyPoints) || 0,
        Number(c.earnedPoints) || 0,
        Number(c.spentPoints) || 0,
        Number(c.totalOrders) || 0,
        Number(c.completedOrders) || 0,
        Number(c.totalBookings) || 0,
        Number(c.totalSpent) || 0,
        linkedOrders,
        c.createdAt || '',
        c.lastActivityAt || '',
      ])
    );
  }

  lines.push('');
  lines.push(formatCsvRow(['SECTION 2: COMPLETE ORDER DATABASE']));
  lines.push(
    formatCsvRow([
      'Order ID',
      'Customer ID',
      'Customer Name',
      'Customer Email',
      'Phone',
      'Delivery / Table Address',
      'Account Type',
      'Dining Mode',
      'Items Ordered',
      'Total Bill (INR)',
      'Order Status',
      '18+ Confirmed',
      'Created At',
    ])
  );

  for (const o of orders) {
    const matchedCustomer =
      (o.userId && customerById.get(o.userId)) ||
      (normPhone(o.phone).length >= 10 ? customerByPhone.get(normPhone(o.phone)) : undefined);

    const customerEmail = o.customerEmail || matchedCustomer?.email || '';
    const accountType = matchedCustomer?.authProvider || (o.userId === 'counter' ? 'counter' : 'guest');

    lines.push(
      formatCsvRow([
        o.id,
        o.userId || matchedCustomer?.id || 'guest',
        o.customerName,
        customerEmail,
        o.phone,
        o.address,
        accountType,
        o.diningMode === 'dine-in'
          ? 'Dine-In'
          : o.diningMode === 'delivery'
          ? 'Delivery'
          : 'Takeaway',
        o.itemsSummary,
        Number(o.subtotal) || 0,
        o.status,
        o.is18Confirmed !== false,
        o.createdAt,
      ])
    );
  }

  return '\uFEFF' + lines.join('\r\n');
}
