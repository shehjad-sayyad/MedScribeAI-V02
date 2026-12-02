# Security architecture

Authenticated account identity comes from Supabase Auth. Database policies verify the caller and enforce access independently of the application. Organizations appear only through active memberships in active organizations. Being able to register an account or file a request grants no role.

Contact and demo records are private. Anonymous writes go through a narrowly scoped function with validation and a per-address submission limit. Distributed abuse controls, operational monitoring and retention policy are still needed before exposing the forms broadly.

Clinical data is outside the implemented scope. Patient data used for development must be synthetic. Production clinical workflows require a separate security and clinical validation effort.
