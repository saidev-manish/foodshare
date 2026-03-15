# Firebase Data Flow Guide

## User Registration Flow

### 1. Email/Password Signup
```
User fills signup form (email, password, name, role)
    ↓
FirebaseAuthContext.signUp() called
    ↓
Firebase Auth creates user account
    ↓
Firestore: Create 'profiles' document with user data
    ↓
Firestore: Create role-specific profile (restaurant_profiles or ngo_profiles)
    ↓
Redirect to /email-confirmation page
```

### 2. Google Sign-In
```
User clicks "Continue with Google"
    ↓
Firebase Auth handles Google popup
    ↓
Check if profile exists in Firestore
    ↓
If new user:
  - Create 'profiles' document
  - Create 'restaurant_profiles' (default role)
    ↓
Redirect to /restaurant/dashboard
```

## Authentication Flow

```
App loads
    ↓
FirebaseAuthProvider initializes
    ↓
onAuthStateChanged listener checks Firebase Auth
    ↓
If user exists:
  - Fetch profile from Firestore 'profiles' collection
  - Set user and profile in context
    ↓
AuthRedirect component checks auth state
    ↓
If authenticated with profile:
  - Redirect to /{role}/dashboard
Else:
  - Show AuthPage
```

## Data Creation Flow

### Creating Food Listing (Restaurant)
```
User fills CreateListing form
    ↓
handleSubmit() called
    ↓
Query Firestore for restaurant_profiles where profile_id = current user
    ↓
Get restaurantId from query result
    ↓
Create document in 'food_listings' collection with:
  - restaurant_profile_id: restaurantId
  - All form data (title, description, dates, etc.)
  - status: 'available'
  - created_at: current timestamp
    ↓
Redirect to /restaurant/dashboard
```

### Requesting Food Donation (NGO)
```
User clicks "Request This Food" on BrowseFood page
    ↓
handleRequest() called
    ↓
Query Firestore for ngo_profiles where profile_id = current user
    ↓
Get ngoId from query result
    ↓
Create document in 'donation_requests' collection with:
  - food_listing_id: selected listing ID
  - ngo_profile_id: ngoId
  - status: 'pending'
  - created_at: current timestamp
    ↓
Show success toast
```

## Data Fetching Flow

### Restaurant Dashboard
```
Component mounts
    ↓
useEffect triggers
    ↓
Query Firestore:
  1. Get restaurant_profiles where profile_id = current user
  2. Get food_listings where restaurant_profile_id = restaurant ID
    ↓
Calculate stats (total, active, completed, meals)
    ↓
Display listings and stats
```

### NGO Dashboard
```
Component mounts
    ↓
useEffect triggers
    ↓
Query Firestore:
  1. Get ngo_profiles where profile_id = current user
  2. Get donation_requests where ngo_profile_id = ngo ID
    ↓
Calculate stats (pending, approved, completed)
    ↓
Display stats
```

### Browse Food (NGO)
```
Component mounts
    ↓
useEffect triggers
    ↓
Query Firestore:
  - Get all food_listings where status = 'available'
    ↓
Display listings with search/filter options
    ↓
User can request food (see "Requesting Food Donation" flow)
```

### Volunteer Dashboard
```
Component mounts
    ↓
useEffect triggers
    ↓
Query Firestore:
  - Get volunteer_assignments where volunteer_profile_id = current user
    ↓
Calculate stats (open, in_progress, completed)
    ↓
Display stats
```

## Admin Operations

### Verify User
```
Admin views AdminVerify page
    ↓
Query Firestore:
  - Get all profiles where role IN ['restaurant', 'ngo']
    ↓
Display list of users with verify/revoke buttons
    ↓
Admin clicks Verify
    ↓
Update Firestore profile document:
  - Set verified = true
    ↓
Refresh list
```

### View Admin Dashboard
```
Admin views AdminDashboard
    ↓
Query Firestore:
  1. Get all profiles (count total users)
  2. Get all food_listings (count total listings)
  3. Filter listings by status = 'completed'
  4. Filter profiles by verified = false
    ↓
Display stats cards
```

## Firestore Query Patterns Used

### 1. Get Single User Profile
```javascript
const profileDoc = await getDoc(doc(db, 'profiles', userId));
```

### 2. Query by Field
```javascript
const q = query(
  collection(db, 'restaurant_profiles'),
  where('profile_id', '==', userId)
);
const snap = await getDocs(q);
```

### 3. Query Multiple Conditions
```javascript
const q = query(
  collection(db, 'profiles'),
  where('role', 'in', ['restaurant', 'ngo'])
);
const snap = await getDocs(q);
```

### 4. Create Document
```javascript
await addDoc(collection(db, 'food_listings'), {
  restaurant_profile_id: restaurantId,
  title: 'Food Title',
  // ... other fields
  created_at: new Date().toISOString(),
});
```

### 5. Update Document
```javascript
await updateDoc(doc(db, 'profiles', userId), {
  verified: true
});
```

## Error Handling

All Firebase operations are wrapped in try-catch blocks:
```javascript
try {
  // Firebase operation
} catch (error) {
  console.error('Error:', error);
  toast.error(error.message);
}
```

## Loading States

All data fetching operations include loading state:
```javascript
const [loading, setLoading] = useState(true);

useEffect(() => {
  const fetch = async () => {
    try {
      setLoading(true);
      // Fetch data
    } finally {
      setLoading(false);
    }
  };
  fetch();
}, []);
```

## Timestamps

All documents include `created_at` timestamp:
```javascript
created_at: new Date().toISOString()
```

This ensures consistent timestamp format across all collections.
