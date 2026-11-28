export const SEED_CUSTOMERS = [
  {
    id: 'customer_001',
    name: 'Ramesh',
    aliases: ['ramesh', 'रमेश', 'ramesh ji', 'रमेशजी'],
    phone: '',
    openingBalancePaise: 120000,
  },
  {
    id: 'customer_002',
    name: 'Sunita',
    aliases: ['sunita', 'सुनीता', 'सुनिता', 'sunita ji'],
    phone: '',
    openingBalancePaise: 30000,
  },
  {
    id: 'customer_003',
    name: 'Anil',
    aliases: ['anil', 'अनिल', 'anil ji'],
    phone: '',
    openingBalancePaise: 0,
  },
];

export function createSeedState(now = new Date()) {
  const createdAt = now.toISOString();
  return {
    version: 1,
    customers: SEED_CUSTOMERS.map((customer) => ({
      ...customer,
      aliases: [...customer.aliases],
      createdAt,
    })),
    transactions: [],
  };
}
