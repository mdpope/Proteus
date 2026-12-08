@extends('layouts.app')
@section('title', 'Life features')
@section('content')
<h1>Life features</h1>
<section class="card">
    <label><input type="checkbox" id="enable-instant-messages" disabled> Instant Messages</label>
    <p>Exchange messages and files with your Life contacts.</p>
    <p data-im-status role="status"></p>
</section>
@endsection
