const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Person = require('../models/Person');
const Transaction = require('../models/Transaction');

function daysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
}

function dateInMonth(year, monthIndexZeroBased, day) {
  return new Date(Date.UTC(year, monthIndexZeroBased, day, 10, 0, 0));
}

async function seedDemoData() {
  const demoEmail = 'demo@khataledger.com';
  let user = await User.findOne({ email: demoEmail });

  if (user) {
    await Transaction.deleteMany({ user: user._id });
    await Person.deleteMany({ user: user._id });
  } else {
    const passwordHash = await bcrypt.hash('demo1234', 10);
    user = await User.create({
      name: 'Aarav Sharma',
      email: demoEmail,
      passwordHash,
      overdueDaysThreshold: 30,
    });
  }

  const peopleData = [
    { name: 'Ram Thapa', phone: '9841234567', notes: 'Colleague from office' },
    { name: 'Sita Gurung', phone: '9851098765', notes: 'College friend' },
    { name: 'Bikash Adhikari', phone: '9803456789', notes: 'Neighbor' },
    { name: 'Nabin Karki', phone: '9812345678', notes: 'Freelance partner' },
    { name: 'Priya Shrestha', phone: '9849876543', notes: 'Cousin' },
    { name: 'Suman Maharjan', phone: '', notes: 'Gym buddy' },
  ];

  const people = {};
  for (const p of peopleData) {
    people[p.name] = await Person.create({
      user: user._id,
      name: p.name,
      phone: p.phone,
      notes: p.notes,
    });
  }

  const currentYear = new Date().getFullYear();
  const prevYear = currentYear - 1;

  const ramLent1 = await Transaction.create({
    user: user._id,
    person: people['Ram Thapa']._id,
    amount: 25000,
    remark: 'Emergency medical support',
    status: 'Lend',
    date: daysAgo(65),
  });

  await Transaction.create({
    user: user._id,
    person: people['Ram Thapa']._id,
    amount: 10000,
    remark: 'Partial repayment via eSewa',
    status: 'Received',
    date: daysAgo(25),
    parentTransaction: ramLent1._id,
  });

  await Transaction.create({
    user: user._id,
    person: people['Ram Thapa']._id,
    amount: 5500,
    remark: 'Flight ticket booking split',
    status: 'To Be Received',
    date: daysAgo(12),
  });

  const sitaLent1 = await Transaction.create({
    user: user._id,
    person: people['Sita Gurung']._id,
    amount: 15000,
    remark: 'Laptop repair advance',
    status: 'Lend',
    date: daysAgo(45),
  });

  await Transaction.create({
    user: user._id,
    person: people['Sita Gurung']._id,
    amount: 15000,
    remark: 'Full repayment via bank transfer',
    status: 'Received',
    date: daysAgo(10),
    parentTransaction: sitaLent1._id,
  });

  await Transaction.create({
    user: user._id,
    person: people['Bikash Adhikari']._id,
    amount: 40000,
    remark: 'Bike downpayment loan',
    status: 'Lend',
    date: daysAgo(75),
  });

  await Transaction.create({
    user: user._id,
    person: people['Nabin Karki']._id,
    amount: 18000,
    remark: 'Shared studio rent',
    status: 'To Be Received',
    date: daysAgo(40),
  });

  await Transaction.create({
    user: user._id,
    person: people['Nabin Karki']._id,
    amount: 6000,
    remark: 'First installment received',
    status: 'Received',
    date: daysAgo(18),
  });

  await Transaction.create({
    user: user._id,
    person: people['Priya Shrestha']._id,
    amount: 12000,
    remark: 'Pokhara trip expenses',
    status: 'To Be Received',
    date: daysAgo(8),
  });

  await Transaction.create({
    user: user._id,
    person: people['Suman Maharjan']._id,
    amount: 8500,
    remark: 'Annual gym membership share',
    status: 'Lend',
    date: daysAgo(3),
  });

  const historicalEntries = [
    { person: 'Ram Thapa', amount: 12000, remark: 'Dashain travel loan', status: 'Lend', date: dateInMonth(prevYear, 9, 12) },
    { person: 'Ram Thapa', amount: 12000, remark: 'Returned after Dashain', status: 'Received', date: dateInMonth(prevYear, 10, 5) },
    { person: 'Bikash Adhikari', amount: 20000, remark: 'Shop inventory', status: 'Lend', date: dateInMonth(currentYear, 0, 15) },
    { person: 'Bikash Adhikari', amount: 20000, remark: 'Shop inventory settled', status: 'Received', date: dateInMonth(currentYear, 1, 20) },
    { person: 'Sita Gurung', amount: 9000, remark: 'Concert tickets', status: 'To Be Received', date: dateInMonth(currentYear, 2, 10) },
    { person: 'Sita Gurung', amount: 9000, remark: 'Ticket money received', status: 'Received', date: dateInMonth(currentYear, 3, 2) },
    { person: 'Nabin Karki', amount: 14000, remark: 'Camera gear rental', status: 'Lend', date: dateInMonth(currentYear, 4, 18) },
    { person: 'Nabin Karki', amount: 14000, remark: 'Camera gear settled', status: 'Received', date: dateInMonth(currentYear, 5, 25) },
    { person: 'Priya Shrestha', amount: 7500, remark: 'Dinner & gift split', status: 'To Be Received', date: dateInMonth(currentYear, 6, 14) },
    { person: 'Priya Shrestha', amount: 7500, remark: 'Settled via Khalti', status: 'Received', date: dateInMonth(currentYear, 7, 1) },
  ];

  for (const item of historicalEntries) {
    await Transaction.create({
      user: user._id,
      person: people[item.person]._id,
      amount: item.amount,
      remark: item.remark,
      status: item.status,
      date: item.date,
    });
  }

  return { user, peopleCount: peopleData.length, transactionCount: 10 + historicalEntries.length };
}

module.exports = { seedDemoData };
