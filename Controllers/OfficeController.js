// Controllers/officeController.js
const Admin = require('../Schema/AdminSchema'); // change to your file path
const adminId = (req) => req.admin?._id || req.admin?.id || req.user;

const FIELDS = ['OrganizationContact', 'Organization_Office_Address', 'Office_area', 'Office_city', 'Office_state', 'postal_code'];

exports.list = async (req, res) => {
  try {
    // select only addresses, so the password and secret code are never sent
    const admin = await Admin.findById(adminId(req)).select('HeadOfficeaddress LocalOfficeaddress').lean();
    if (!admin) return res.status(404).json({ success: false, message: 'Admin not found' });

    const tag = (list = [], addresstype) => list.map((o) => ({ ...o, addresstype }));
    res.json({
      success: true,
      offices: [...tag(admin.HeadOfficeaddress, 'HEAD'), ...tag(admin.LocalOfficeaddress, 'LOCAL')],
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.add = async (req, res) => {
  try {
    const isHead = req.body.addresstype === 'HEAD';
    const key = isHead ? 'HeadOfficeaddress' : 'LocalOfficeaddress';
    const office = Object.fromEntries(FIELDS.map((f) => [f, req.body[f]]));
    office.addresstype = isHead ? 'HEAD' : 'LOCAL';

    const filter = { _id: adminId(req) };
    if (isHead) filter['HeadOfficeaddress.0'] = { $exists: false }; // only one head office

    const result = await Admin.updateOne(filter, { $push: { [key]: office } }, { runValidators: true });
    if (!result.matchedCount) {
      return res.status(409).json({ success: false, message: isHead ? 'Head office already exists' : 'Admin not found' });
    }
    res.status(201).json({ success: true });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

exports.update = async (req, res) => {
  try {
    const key = req.body.addresstype === 'HEAD' ? 'HeadOfficeaddress' : 'LocalOfficeaddress';
    const changes = Object.fromEntries(FIELDS.map((f) => [`${key}.$.${f}`, req.body[f]]));
    const result = await Admin.updateOne(
      { _id: adminId(req), [`${key}._id`]: req.params.id },
      { $set: changes }, { runValidators: true },
    );
    if (!result.matchedCount) return res.status(404).json({ success: false, message: 'Office not found' });
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

exports.remove = async (req, res) => {
  try {
    const result = await Admin.updateOne(
      { _id: adminId(req) },
      { $pull: { HeadOfficeaddress: { _id: req.params.id }, LocalOfficeaddress: { _id: req.params.id } } },
    );
    if (!result.modifiedCount) return res.status(404).json({ success: false, message: 'Office not found' });
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};